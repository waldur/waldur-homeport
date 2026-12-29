import {
  ArrowLeftIcon,
  EnvelopeSimpleIcon,
  PaintBrushIcon,
  PencilSimpleIcon,
  PlusCircleIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import {
  FC,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CallWorkflowStep,
  CallWorkflowStepNotificationRule,
  WorkflowDescription,
} from 'waldur-js-client';

import {
  AlertItem,
  Badge,
  BaseButton,
  NativeSelect,
  ProgressStep,
  usePageBreakpointDown,
} from 'waldur-ui';
import { WizardStepIndicator } from 'waldur-wizard';

import { DirtyFormContext } from '@/core/DirtyFormContext';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { splitEmailList } from '@/proposals/emailList';
import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
} from '@/proposals/workflow/queries';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { useUser } from '@/workspace/hooks';

import { useCallWorkflowDescription } from '../queries';

import { isApplicantAudience, recipientLabel, triggerLabel } from './labels';
import { MailCustomisePane } from './MailCustomisePane';
import { canEditMailOf, previewErrorText } from './MailDialog';
import { RuleForm, useDeleteRule } from './MailRuleForm';
import { MailView } from './MailView';
import {
  MailTarget,
  useCallForMail,
  useMailPreview,
  useProposalTeamRoles,
  useStepRules,
} from './queries';

/** The pages of one mail: as it is sent, the rule sending it, its words. */
type StepMailPage = 'preview' | 'rule' | 'wording';

type View =
  | { kind: 'list' }
  | { kind: 'new' }
  | { kind: 'mail'; rule: string; page: StepMailPage };

const pageLabel = (page: StepMailPage) =>
  ({
    preview: translate('Preview'),
    rule: translate('Rule'),
    wording: translate('Wording'),
  })[page];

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

const matches = (
  rule: { trigger: string; recipient: string; days_before?: number | null },
  mail: Pick<MailTarget, 'trigger' | 'recipient' | 'daysBefore'>,
) =>
  rule.trigger === mail.trigger &&
  rule.recipient === mail.recipient &&
  (mail.daysBefore == null || rule.days_before === mail.daysBefore);

/** Whose wording the rule's mail is sent in, from the call's description. */
const wordingBadge = (
  description: WorkflowDescription | undefined,
  stepKey: string,
  rule: CallWorkflowStepNotificationRule,
) => {
  const described = description?.steps
    .find((step) => step.key === stepKey)
    ?.notifications.find((row) =>
      matches(row, {
        trigger: rule.trigger,
        recipient: rule.recipient,
        daysBefore: rule.days_before,
      }),
    );
  if (!described?.customised) return null;
  return (
    <Badge variant="primary" size="sm" shape="pill" tone="outline">
      {described.step_customised
        ? translate('Customized for this step')
        : translate('Customized')}
    </Badge>
  );
};

const MailList: FC<{
  callUuid: string;
  step?: CallWorkflowStep;
  stepKey: string;
  rules: CallWorkflowStepNotificationRule[];
  canEdit: boolean;
  onOpen(rule: CallWorkflowStepNotificationRule, page: StepMailPage): void;
  onAdd(): void;
}> = ({ callUuid, step, stepKey, rules, canEdit, onOpen, onAdd }) => {
  const { data: description } = useCallWorkflowDescription(callUuid);
  const { data: teamRoles } = useProposalTeamRoles();
  const isPhone = usePageBreakpointDown('sm');
  // An applicant rule's proposal roles, by their current names.
  const notifiedRoles = (row: CallWorkflowStepNotificationRule) => {
    const names = row.notified_proposal_roles ?? [];
    if (!names.length) return translate('All team roles');
    return names
      .map((name) => {
        const role = teamRoles?.find((candidate) => candidate.name === name);
        return role?.description || name;
      })
      .join(', ');
  };
  const remove = useDeleteRule(callUuid, stepKey);
  const tableProps = useTable<CallWorkflowStepNotificationRule>({
    table: `StepNotifications-${callUuid}-${stepKey}`,
    fetchData: () =>
      Promise.resolve({ rows: rules, resultCount: rules.length }),
  });
  const columns: Column<CallWorkflowStepNotificationRule>[] = [
    {
      title: translate('Event'),
      render: ({ row }) => <>{triggerLabel(row.trigger, row.days_before)}</>,
    },
    {
      title: translate('Audience'),
      render: ({ row }) => {
        const extra = splitEmailList(row.extra_emails);
        return (
          <>
            {recipientLabel(row.recipient)}
            {row.proposal_role_name ? ` (${row.proposal_role_name})` : ''}
            {isApplicantAudience(row.recipient, step)
              ? ` (${notifiedRoles(row)})`
              : ''}
            {extra.length > 0 && (
              <div
                className="text-quaternary text-sm"
                data-testid="rule-extra-emails"
              >
                {translate('Copied to: {addresses}', {
                  addresses: extra.join(', '),
                })}
              </div>
            )}
          </>
        );
      },
    },
    {
      title: translate('State'),
      render: ({ row }) =>
        row.is_enabled === false ? (
          <Badge variant="neutral" size="sm" shape="pill" tone="outline">
            {translate('Disabled')}
          </Badge>
        ) : (
          <Badge variant="success" size="sm" shape="pill" tone="outline">
            {translate('Enabled')}
          </Badge>
        ),
    },
    {
      title: translate('Wording'),
      render: ({ row }) =>
        wordingBadge(description, stepKey, row) ?? (
          <span className="text-quaternary">{translate('Default')}</span>
        ),
    },
  ];
  return (
    <div data-testid="step-notifications-list">
      <Table<CallWorkflowStepNotificationRule>
        {...tableProps}
        rows={rules}
        columns={columns}
        rowKey="uuid"
        hideTitle
        // Above phone width: a 44px band, inset like the cells, Add rule at
        // its right. A phone keeps the table's own toolbar layout.
        headerClassName="page-sm:h-11 page-sm:min-h-11 page-sm:py-0 page-sm:mx-0! page-sm:px-4! page-sm:*:my-0 page-sm:[&_.grow]:justify-end"
        verboseName={translate('notification rules')}
        hasActionBar={canEdit}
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
        // A few rows need no room kept.
        minHeight="auto"
        fullWidth
        // The card frames header and rows: no second frame round the rows.
        className="[&_[data-slot=table-responsive]]:border-0!"
        hasPagination={false}
        placeholderHasRetry={false}
        rowActions={({ row }) => (
          <ActionsDropdown row={row}>
            <ActionItem
              title={translate('See the mail')}
              action={() => onOpen(row, 'preview')}
              iconNode={<EnvelopeSimpleIcon weight="bold" />}
            />
            {canEdit && (
              <ActionItem
                title={translate('Edit the rule')}
                action={() => onOpen(row, 'rule')}
                iconNode={<PencilSimpleIcon weight="bold" />}
              />
            )}
            {canEdit && (
              <ActionItem
                title={translate('Change the wording')}
                action={() => onOpen(row, 'wording')}
                iconNode={<PaintBrushIcon weight="bold" />}
              />
            )}
            {canEdit && (
              <ActionItem
                title={translate('Delete')}
                action={() => remove(row)}
                iconNode={<TrashIcon weight="bold" />}
                iconColor="danger"
                className="text-danger"
              />
            )}
          </ActionsDropdown>
        )}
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
    {preview.isLoading ? (
      <LoadingSpinner />
    ) : preview.error ? (
      <AlertItem
        variant="warning"
        role="alert"
        title={previewErrorText(preview.error)}
      />
    ) : preview.data ? (
      <MailView mail={preview.data} htmlOnly />
    ) : null}
  </div>
);

const WordingPage: FC<{
  callUuid: string;
  target: MailTarget;
  preview: ReturnType<typeof useMailPreview>;
  footerSlot: HTMLElement | null;
  onDirtyChange(dirty: boolean): void;
}> = ({ callUuid, target, preview, footerSlot, onDirtyChange }) => {
  const [status, setStatus] = useState<HTMLParagraphElement | null>(null);
  if (preview.isLoading) return <LoadingSpinner />;
  if (!preview.data) {
    return (
      <AlertItem variant="warning" title={previewErrorText(preview.error)} />
    );
  }
  return (
    <div data-testid="step-notification-wording">
      <p ref={setStatus} className="text-quaternary text-sm mb-3" />
      <MailCustomisePane
        callUuid={callUuid}
        mailKey={preview.data.key}
        target={target}
        footerSlot={footerSlot}
        statusSlot={status}
        defaultScope="step"
        onDirtyChange={onDirtyChange}
      />
    </div>
  );
};

interface Props {
  resolve: {
    callUuid: string;
    stepKey: string;
    stepName?: string;
    /** A mail of the step to open on, as the notification matrix names it. */
    mail?: Pick<MailTarget, 'trigger' | 'recipient' | 'daysBefore'>;
    /** The page of that mail to open on. */
    page?: StepMailPage;
  };
}

/**
 * The mail a step sends, from the step's own row: each notification rule of
 * the step, and for each its preview, its rule and its wording, a page each
 * with its own Save. Leaving a page with changes not saved asks first.
 * Read-only for whoever may not change the call: the previews only.
 */
export const StepNotificationsDialog: FC<Props> = ({ resolve }) => {
  const { callUuid, stepKey } = resolve;
  const user = useUser();
  const { confirm } = useModal();
  const { data: call } = useCallForMail(callUuid);
  const canEdit = canEditMailOf(user, call);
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
  const opening = useMemo<View>(() => {
    const rule = resolve.mail
      ? rules?.find((candidate) => matches(candidate, resolve.mail!))
      : undefined;
    return rule
      ? { kind: 'mail', rule: rule.uuid, page: resolve.page ?? 'preview' }
      : { kind: 'list' };
  }, [rules, resolve.mail, resolve.page]);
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

  // Changes not saved make leaving the page ask here, and closing the
  // dialog (Escape, its ×, a click outside) ask in the modal's own guard.
  const dirty = useRef(false);
  const { setIsDirty } = useContext(DirtyFormContext);
  const setDirty = useCallback(
    (value: boolean) => {
      dirty.current = value;
      setIsDirty(value);
    },
    [setIsDirty],
  );
  useEffect(() => () => setIsDirty(false), [setIsDirty]);
  const go = useCallback(
    (next: View) => {
      const leave = () => {
        setDirty(false);
        setChosen(next);
      };
      if (!dirty.current) {
        leave();
        return;
      }
      confirm(
        translate('Discard your changes?'),
        translate(
          'The changes on this page are not saved: leaving discards them.',
        ),
      ).then(leave, () => undefined);
    },
    [confirm, setDirty],
  );

  // The round whose schedule gives the step's deadline in the preview.
  const [round, setRound] = useState<string | null>(null);
  const target = rule
    ? { ...ruleTarget(rule, stepKey, stepName), round }
    : undefined;
  const preview = useMailPreview(callUuid, target ?? {}, Boolean(target));
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);

  const indicator = useMemo<ProgressStep[]>(
    () =>
      pages.map((key) => ({
        key,
        completed: false,
        label: pageLabel(key),
        ...(key !== page && {
          labelClass: 'text-brand-secondary hover:underline cursor-pointer',
        }),
      })),
    [pages, page],
  );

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

  const body = isLoading ? (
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
      <WordingPage
        // A new form for another mail: no wording carried across.
        key={rule.uuid}
        callUuid={callUuid}
        target={target}
        preview={preview}
        footerSlot={footer}
        onDirtyChange={setDirty}
      />
    ) : (
      <PreviewPage
        rule={rule}
        preview={preview}
        rounds={call?.rounds ?? []}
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
                <WizardStepIndicator
                  steps={indicator}
                  value={indicator[pages.indexOf(page)]}
                  onClick={(_, index) =>
                    // The page shown is no page left: nothing to discard,
                    // and asking would stop guarding the changes after.
                    rule &&
                    pages[index] !== page &&
                    go({ kind: 'mail', rule: rule.uuid, page: pages[index] })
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
