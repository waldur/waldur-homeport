import { ArrowLeftIcon, PlusCircleIcon } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, ReactNode, useCallback, useMemo, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallWorkflowStep,
  CallWorkflowStepNotificationRule,
} from 'waldur-js-client';
import {
  AlertItem,
  BaseButton,
  CloseDialogButton,
  LoadingSpinner,
  ModalDialog,
  NativeSelect,
  usePageBreakpointDown,
} from 'waldur-ui';

import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
} from '../workflow/queries';

import { previewErrorText } from './errors';
import { recipientLabel, triggerLabel } from './labels';
import { MailPages, MailWordingPage, useUnsavedPage } from './MailPages';
import { RuleForm } from './MailRuleForm';
import { MailView } from './MailView';
import {
  MailTarget,
  StepMail,
  useMailPreview,
  useRuleOfMail,
  useStepRules,
} from './queries';
import { StepMailPage, StepRulesTable } from './StepRulesTable';

type View =
  | { kind: 'list' }
  | { kind: 'new' }
  | { kind: 'mail'; rule: string; page: StepMailPage };

/** The rule's mail, as the preview and wording endpoints name it. */
const ruleTarget = (
  rule: CallWorkflowStepNotificationRule,
  stepKey: string,
  stepName: string,
): MailTarget => ({
  step: stepKey,
  stepName,
  trigger: rule.trigger,
  recipient: rule.recipient,
  daysBefore: rule.days_before ?? null,
});

const MailList: FC<{
  callUuid: string;
  step?: CallWorkflowStep;
  stepKey: string;
  rules: CallWorkflowStepNotificationRule[];
  canEdit: boolean;
  onOpen(rule: CallWorkflowStepNotificationRule, page: StepMailPage): void;
  onAdd(): void;
}> = ({ callUuid, step, stepKey, rules, canEdit, onOpen, onAdd }) => {
  const isPhone = usePageBreakpointDown('sm');
  return (
    <div data-testid="step-notifications-list">
      <StepRulesTable
        table={`StepNotifications-${callUuid}-${stepKey}`}
        callUuid={callUuid}
        stepKey={stepKey}
        step={step}
        rules={rules}
        canEdit={canEdit}
        onOpen={onOpen}
        card
        tableActions={
          canEdit && (
            <BaseButton
              variant="primary"
              size={isPhone ? 'lg' : 'sm'}
              label={translate('Add rule')}
              iconNode={<PlusCircleIcon weight="bold" />}
              onClick={onAdd}
              data-testid="step-notifications-add"
            />
          )
        }
      />
    </div>
  );
};

const PreviewPage: FC<{
  rule: CallWorkflowStepNotificationRule;
  preview: ReturnType<typeof useMailPreview>;
  /** The call's rounds: the deadline follows the schedule of the one
   * picked, the latest by default. */
  rounds: { uuid: string; name: string }[];
  round: string | null;
  onRoundChange(round: string | null): void;
}> = ({ rule, preview, rounds, round, onRoundChange }) => (
  <div className="flex flex-col gap-3" data-testid="step-notification-preview">
    {rounds.length > 1 && (
      <NativeSelect
        size="sm"
        fit
        value={round ?? ''}
        onChange={(event) => onRoundChange(event.target.value || null)}
        aria-label={translate('Round schedule')}
      >
        <option value="">{translate('Latest round')}</option>
        {rounds.map((callRound) => (
          <option key={callRound.uuid} value={callRound.uuid}>
            {callRound.name}
          </option>
        ))}
      </NativeSelect>
    )}
    {rule.is_enabled === false && (
      <AlertItem
        variant="warning"
        title={translate('This rule is switched off: the mail is not sent.')}
      />
    )}
    <p className="text-quaternary text-sm mb-0">
      {translate(
        'As it would be sent on an example proposal of this call. Nothing is sent, and no real person is named.',
      )}
    </p>
    {preview.isFetching ? (
      // Not the mail read before: its wording may have just been saved.
      <LoadingSpinner />
    ) : preview.error ? (
      <AlertItem
        variant="warning"
        role="alert"
        title={previewErrorText(preview.error)}
      />
    ) : preview.data ? (
      <MailView mail={preview.data} />
    ) : null}
  </div>
);

export interface StepNotificationsDialogProps {
  resolve: {
    callUuid: string;
    stepKey: string;
    stepName?: string;
    /** A mail of the step to open on, as the notification matrix names it. */
    mail?: StepMail;
    /** One of the step's rules to open on, by its uuid. */
    rule?: string;
    /** The page of that mail or rule to open on. */
    page?: StepMailPage;
    /** Open on a new rule. */
    adding?: boolean;
  };
  /** Whether the user may change the call's rules and wording. */
  canEdit: boolean;
  /** The call's rounds, whose schedules give a preview its deadline. */
  rounds?: { uuid: string; name: string }[];
  /** Staff's way to the portal's own wording, on the Wording page. */
  portalWordingLink?: ReactNode;
}

/**
 * The mail a step sends, from the step's own row: each notification rule of
 * the step, and for each its preview, its rule and its wording, a page each
 * with its own Save. Leaving a page with changes not saved asks first.
 * Read-only for whoever may not change the call: the previews only.
 */
export const StepNotificationsDialog: FC<StepNotificationsDialogProps> = ({
  resolve,
  canEdit,
  rounds = [],
  portalWordingLink,
}) => {
  const { callUuid, stepKey } = resolve;
  const { data: steps } = useQuery<CallWorkflowStep[]>({
    queryKey: callWorkflowStepsKey(callUuid),
    queryFn: () => fetchCallWorkflowSteps(callUuid),
    refetchOnWindowFocus: false,
  });
  const step = steps?.find((candidate) => candidate.key === stepKey);
  const stepName = step?.name || resolve.stepName || stepKey;
  const { data: rules, isLoading, error } = useStepRules(callUuid, stepKey);

  const [chosen, setChosen] = useState<View | null>(null);
  // Opened on a mail: that mail, once the step's rules are in.
  const opened = useRuleOfMail(callUuid, rules, resolve.mail);
  const openedRule = resolve.rule ?? opened.rule?.uuid;
  const opening: View = resolve.adding
    ? { kind: 'new' }
    : openedRule
      ? { kind: 'mail', rule: openedRule, page: resolve.page ?? 'preview' }
      : { kind: 'list' };
  const wanted = chosen ?? opening;
  const rule =
    wanted.kind === 'mail'
      ? rules?.find((candidate) => candidate.uuid === wanted.rule)
      : undefined;
  // A mail whose rule went away (deleted) leaves for the list.
  const view: View =
    wanted.kind === 'mail' && !rule ? { kind: 'list' } : wanted;
  const pages = useMemo<StepMailPage[]>(
    () => (canEdit ? ['preview', 'rule', 'wording'] : ['preview']),
    [canEdit],
  );
  const page =
    view.kind === 'mail' && pages.includes(view.page) ? view.page : 'preview';

  const { setDirty, leave } = useUnsavedPage();
  const go = useCallback((next: View) => leave(() => setChosen(next)), [leave]);

  // The round whose schedule gives the step's deadline in the preview.
  const [round, setRound] = useState<string | null>(null);
  const target = rule
    ? { ...ruleTarget(rule, stepKey, stepName), round }
    : undefined;
  const preview = useMailPreview(callUuid, target ?? {}, Boolean(target));
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);

  const subtitle =
    view.kind === 'mail' && rule
      ? translate('{event} → {audience}', {
          event: triggerLabel(rule.trigger, rule.days_before),
          audience: recipientLabel(rule.recipient),
        })
      : view.kind === 'new'
        ? translate('Add a rule')
        : translate(
            'Who is mailed on which event of this step. Open a mail to see it as it would be sent, change its rule, or word it for this step or the whole call.',
          );

  const body =
    isLoading || (!chosen && opened.isLoading) ? (
      <LoadingSpinner />
    ) : error || !rules ? (
      <AlertItem
        variant="error"
        title={translate("Unable to load the step's notifications.")}
      />
    ) : view.kind === 'new' ? (
      step ? (
        <RuleForm
          callUuid={callUuid}
          step={step}
          footerSlot={footer}
          onDirtyChange={setDirty}
          onDone={(saved) => {
            setDirty(false);
            setChosen(
              saved
                ? { kind: 'mail', rule: saved, page: 'preview' }
                : { kind: 'list' },
            );
          }}
        />
      ) : (
        <LoadingSpinner />
      )
    ) : view.kind === 'mail' && rule && target ? (
      page === 'rule' ? (
        step ? (
          <RuleForm
            key={rule.uuid}
            callUuid={callUuid}
            step={step}
            rule={rule}
            footerSlot={footer}
            onDirtyChange={setDirty}
            onDone={(saved) => {
              setDirty(false);
              // Cancel goes back to the step's mails; a saved rule stays.
              if (!saved) setChosen({ kind: 'list' });
            }}
          />
        ) : (
          <LoadingSpinner />
        )
      ) : page === 'wording' ? (
        preview.isLoading ? (
          <LoadingSpinner />
        ) : preview.data ? (
          <MailWordingPage
            // A new form for another mail: no wording carried across.
            key={rule.uuid}
            callUuid={callUuid}
            mailKey={preview.data.key}
            target={target}
            footerSlot={footer}
            onDirtyChange={setDirty}
            portalWordingLink={portalWordingLink}
          />
        ) : (
          <AlertItem
            variant="warning"
            title={previewErrorText(preview.error)}
          />
        )
      ) : (
        <PreviewPage
          rule={rule}
          preview={preview}
          rounds={rounds}
          round={round}
          onRoundChange={setRound}
        />
      )
    ) : (
      <MailList
        callUuid={callUuid}
        step={step}
        stepKey={stepKey}
        rules={rules}
        canEdit={canEdit}
        onOpen={(row, next) => go({ kind: 'mail', rule: row.uuid, page: next })}
        onAdd={() => go({ kind: 'new' })}
      />
    );

  return (
    <ModalDialog
      title={translate('Notifications: {step}', { step: stepName })}
      subtitle={subtitle}
      extra={
        view.kind === 'list' ? undefined : (
          // Back to the step's mails above the pages, not in the footer:
          // the wording's own buttons fill that.
          <div className="flex w-full flex-col gap-2">
            <BaseButton
              variant="text-primary"
              size="sm"
              className="self-start p-0"
              iconNode={<ArrowLeftIcon weight="bold" />}
              label={translate('All mails')}
              onClick={() => go({ kind: 'list' })}
              data-testid="step-notifications-back"
            />
            {view.kind === 'mail' && pages.length > 1 && (
              <div className="w-full" data-testid="step-notification-pages">
                <MailPages
                  pages={pages}
                  page={page}
                  onChange={(next) =>
                    rule && go({ kind: 'mail', rule: rule.uuid, page: next })
                  }
                />
              </div>
            )}
          </div>
        )
      }
      footer={
        <>
          {/* Close only where nothing is edited: a form's own buttons take
              the footer (the header's close button stays). */}
          {(view.kind === 'list' ||
            (view.kind === 'mail' && page === 'preview')) && (
            <CloseDialogButton label={translate('Close')} />
          )}
          <div ref={setFooter} className="contents" />
        </>
      }
    >
      {body}
    </ModalDialog>
  );
};
