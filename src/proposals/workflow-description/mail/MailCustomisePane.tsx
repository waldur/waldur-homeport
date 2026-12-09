import {
  ArrowCounterClockwiseIcon,
  PaperPlaneTiltIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Form, FormSpy, useFormState } from 'react-final-form';
import { useSelector } from 'react-redux';
import {
  CallNotificationMailType,
  NotificationPreview,
  NotificationVariable,
  proposalProtectedCallsNotificationOverridesDestroy,
  proposalProtectedCallsNotificationOverridesSet,
  proposalProtectedCallsNotificationPreviewDraft,
  proposalProtectedCallsNotificationPreviewSend,
} from 'waldur-js-client';

import {
  AlertItem,
  BaseButton,
  BusyIndicator,
  Code,
  SegmentedControl,
} from 'waldur-ui';

import { Link } from '@/core/Link';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { useDebouncedValue } from '@/core/useDebouncedValue';
import { BooleanGroup, MonacoGroup, TextGroup } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { isStaff } from '@/workspace/selectors';

import { FixedHeightTabs } from '../FixedHeightTabs';
import { callWorkflowDescriptionKey, callWorkflowHistoryKey } from '../queries';

import { fieldErrors } from './errors';
import { MailView } from './MailView';
import {
  MailTarget,
  mailTypesKey,
  previewQuery,
  useMailTypes,
  retryBusyPreview,
  retryWhileBusy,
} from './queries';

interface WordingValues {
  subject: string;
  body_text: string;
  body_html: string;
  enabled: boolean;
}

const WORDING_FIELDS = ['subject', 'body_text', 'body_html', 'enabled'];

// The bodies' editors, and the most a longer tab takes before it scrolls:
// the tabs keep one height, so the tallest sets it for all.
const EDITOR_HEIGHT = 400;

const wordingErrors = (error: unknown) => fieldErrors(error, WORDING_FIELDS);

/** Whom a step's mail is worded for: this step, or every step of the call. */
export type Scope = 'step' | 'call';

const wordingValues = (wording: {
  subject: string;
  body_text: string;
  body_html?: string;
  enabled?: boolean;
}): WordingValues => ({
  subject: wording.subject,
  body_text: wording.body_text,
  body_html: wording.body_html ?? '',
  enabled: wording.enabled ?? true,
});

const VariablesTable: FC<{ mailType: CallNotificationMailType }> = ({
  mailType,
}) => {
  const rows = mailType.variables;
  const tableProps = useTable<NotificationVariable>({
    table: `MailVariables-${mailType.key}`,
    fetchData: () => Promise.resolve({ rows, resultCount: rows.length }),
  });
  const columns: Column<NotificationVariable>[] = [
    {
      title: translate('Variable'),
      render: ({ row }) => <Code>{`{{ ${row.name} }}`}</Code>,
    },
    {
      title: translate('Description'),
      render: ({ row }) => <>{row.description}</>,
    },
  ];
  return (
    <>
      <p className="text-quaternary text-sm mb-3">
        {translate(
          'Only these reach the wording, as the recipient would read them. Tags: if, for, with, firstof, now, cycle; filters such as date, default, join, pluralize, upper, lower, linebreaksbr.',
        )}
      </p>
      <Table<NotificationVariable>
        {...tableProps}
        rows={rows}
        columns={columns}
        rowKey="name"
        verboseName={translate('variables')}
        hideTitle
        hasActionBar={false}
        cardBordered={false}
        bodyClassName="p-0"
        hasPagination={false}
        placeholderHasRetry={false}
      />
    </>
  );
};

/** The draft rendered on the server as the mail would be, while editing. */
const DraftPreview: FC<{
  callUuid: string;
  target: MailTarget;
  forStep: boolean;
}> = ({ callUuid, target, forStep }) => {
  const { values } = useFormState<WordingValues>({
    subscription: { values: true },
  });
  const draft = useDebouncedValue(
    {
      subject: values.subject ?? '',
      body_text: values.body_text ?? '',
      body_html: values.body_html ?? '',
    },
    600,
  );
  const draftKey = JSON.stringify(draft);
  const { data, error, isFetching } = useQuery<NotificationPreview>({
    queryKey: ['callMailDraftPreview', callUuid, target, forStep, draftKey],
    queryFn: () =>
      proposalProtectedCallsNotificationPreviewDraft({
        path: { uuid: callUuid },
        body: {
          ...(previewQuery(target) as any),
          ...draft,
          for_step: forStep,
        },
      }).then((response) => response.data),
    enabled: Boolean(draft.subject.trim() && draft.body_text.trim()),
    retry: retryBusyPreview,
    retryDelay: 600,
    refetchOnWindowFocus: false,
    placeholderData: (previous) => previous,
  });
  const errors = error ? wordingErrors(error) : null;
  return (
    <div data-testid="mail-draft-preview">
      <BusyIndicator
        active={isFetching}
        label={translate('Rendering…')}
        className="mb-1.5"
      />
      {errors ? (
        <AlertItem
          variant="error"
          title={translate('The wording cannot be rendered.')}
          body={Object.values(errors).join(' ')}
        />
      ) : data ? (
        <MailView mail={data} htmlOnly />
      ) : (
        <p className="text-quaternary text-sm">
          {translate('Give a subject and a text body to see the mail.')}
        </p>
      )}
    </div>
  );
};

/**
 * The call's own wording of the mail: subject, text and HTML bodies, with
 * the variables it may use and a live preview rendered on the server.
 * Saving validates it there; reset goes back to the portal's wording.
 * Opened on a step's mail, it words the mail for every step of the call or
 * for that step only, sent in place of the call's wording.
 */
export const MailCustomisePane: FC<{
  callUuid: string;
  mailKey: string;
  target: MailTarget;
  /** Where Save and Reset go, always in sight. */
  footerSlot?: HTMLElement | null;
  /** Where the line saying whose wording this is goes. */
  statusSlot?: HTMLElement | null;
  /**
   * The scope a step's mail opens on when the step does not word it
   * itself: the step's own notifications start on the step alone, so that
   * saving does not change the mail of every other step unawares.
   */
  defaultScope?: Scope;
  /** Told whether the wording holds changes not saved yet. */
  onDirtyChange?(dirty: boolean): void;
}> = ({
  callUuid,
  mailKey,
  target,
  footerSlot,
  statusSlot,
  defaultScope = 'call',
  onDirtyChange,
}) => {
  const { data: mailTypes, isLoading } = useMailTypes(callUuid);
  const mailType = mailTypes?.find((row) => row.key === mailKey);
  const queryClient = useQueryClient();
  const { confirm } = useModal();
  const { showSuccess, showError, showErrorResponse } = useNotify();
  const staff = useSelector(isStaff);
  const callOverride = mailType?.override;
  const stepOverride = target.step
    ? mailType?.step_overrides?.find((row) => row.step === target.step)
    : undefined;
  // A step that words the mail itself opens on its own wording.
  const [scopeChoice, setScopeChoice] = useState<Scope | null>(null);
  const scope: Scope = target.step
    ? (scopeChoice ?? (stepOverride ? 'step' : defaultScope))
    : 'call';
  const override = scope === 'step' ? stepOverride : callOverride;
  const [sending, setSending] = useState(false);

  const initialValues = useMemo<WordingValues | undefined>(
    () =>
      mailType
        ? override
          ? wordingValues(override)
          : // A step's own wording starts from the call's, if it has one.
            scope === 'step' && callOverride
            ? { ...wordingValues(callOverride), enabled: true }
            : { ...wordingValues(mailType.portal_wording), enabled: true }
        : undefined,
    [mailType, override, callOverride, scope],
  );

  const refresh = () =>
    Promise.all(
      [
        mailTypesKey(callUuid),
        ['callMailPreview', callUuid],
        callWorkflowDescriptionKey(callUuid),
        callWorkflowHistoryKey(callUuid),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );

  const onSubmit = async (values: WordingValues) => {
    try {
      await proposalProtectedCallsNotificationOverridesSet({
        path: { uuid: callUuid },
        body: {
          mail_type: mailType!.mail_type,
          variant: mailType!.variant,
          step: scope === 'step' ? target.step : null,
          ...values,
        },
      });
    } catch (error) {
      const errors = wordingErrors(error);
      if (Object.keys(errors).length) return errors;
      showErrorResponse(error, translate('Unable to save the wording.'));
      return;
    }
    await refresh();
    showSuccess(
      scope === 'step'
        ? translate('The step now words this mail itself.')
        : translate('The call now words this mail itself.'),
    );
  };

  /** The mail, in the wording being edited, to the user's own address. */
  const sendToMe = async (values: WordingValues) => {
    setSending(true);
    try {
      const response = await retryWhileBusy(() =>
        proposalProtectedCallsNotificationPreviewSend({
          path: { uuid: callUuid },
          body: {
            ...(previewQuery(target) as any),
            subject: values.subject ?? '',
            body_text: values.body_text ?? '',
            body_html: values.body_html ?? '',
            for_step: scope === 'step',
          },
        }),
      );
      if (response.data.sent) {
        showSuccess(
          translate('The preview was sent to {email}.', {
            email: response.data.email,
          }),
        );
      } else {
        showError(response.data.detail);
      }
    } catch (error) {
      const errors = wordingErrors(error);
      if (Object.keys(errors).length) {
        showError(Object.values(errors).join(' '));
      } else {
        showErrorResponse(error, translate('Unable to send the preview.'));
      }
    } finally {
      setSending(false);
    }
  };

  const reset = async () => {
    if (!override) return;
    try {
      await confirm(
        translate('Reset to default'),
        scope === 'step'
          ? translate(
              "This step's own wording of the mail is removed: the call's wording, or else the portal's, is sent instead.",
            )
          : translate(
              "This call's own wording of the mail is removed: the portal's wording is sent instead.",
            ),
      );
    } catch {
      return;
    }
    try {
      await proposalProtectedCallsNotificationOverridesDestroy({
        path: { uuid: callUuid, obj_uuid: override.uuid },
      });
    } catch (error) {
      showErrorResponse(error, translate('Unable to reset the wording.'));
      return;
    }
    await refresh();
    setScopeChoice(null);
    showSuccess(
      scope === 'step'
        ? translate("The step's own wording is removed.")
        : translate("The portal's wording is sent again."),
    );
  };

  if (isLoading) return <LoadingSpinner />;
  if (!mailType || !initialValues) {
    return (
      <AlertItem
        variant="warning"
        title={translate('A call cannot word this mail itself.')}
      />
    );
  }
  return (
    <Form<WordingValues>
      onSubmit={onSubmit}
      initialValues={initialValues}
      keepDirtyOnReinitialize={false}
      render={({
        handleSubmit,
        submitting,
        pristine,
        submitError,
        form,
        values,
      }) => (
        <form onSubmit={handleSubmit} data-testid="mail-customise-form">
          {onDirtyChange && (
            <FormSpy
              subscription={{ dirty: true }}
              onChange={({ dirty }) => onDirtyChange(dirty)}
            />
          )}
          {statusSlot &&
            createPortal(
              override
                ? scope === 'step'
                  ? translate(
                      'This step words the mail itself. Last changed by {who}.',
                      { who: override.updated_by_name ?? '—' },
                    )
                  : translate(
                      'This call words the mail itself. Last changed by {who}.',
                      { who: override.updated_by_name ?? '—' },
                    )
                : scope === 'step' && callOverride
                  ? translate("Starts from the call's wording of the mail.")
                  : mailType.portal_overridden
                    ? translate(
                        "Starts from the portal's wording, which staff changed for the whole portal.",
                      )
                    : translate("Starts from the portal's wording."),
              statusSlot,
            )}
          {submitError && (
            <AlertItem variant="error" title={submitError} className="mb-3" />
          )}
          {target.step && (
            // A step's mail is worded once for every step of the call, or
            // by the step for itself: the page is opened on one step.
            <div className="mb-3 flex flex-col gap-2">
              <SegmentedControl<Scope>
                aria-label={translate('Worded for')}
                data-testid="mail-wording-scope-control"
                options={[
                  {
                    value: 'call',
                    label: translate('Every step of this call'),
                  },
                  {
                    value: 'step',
                    label: translate('{step} only', {
                      step: target.stepName ?? target.step,
                    }),
                  },
                ]}
                value={scope}
                onValueChange={(value) => {
                  if (pristine || value === scope) {
                    setScopeChoice(value);
                    return;
                  }
                  confirm(
                    translate('Discard your changes?'),
                    translate(
                      'The wording you changed is not saved: switching discards it.',
                    ),
                  ).then(
                    () => setScopeChoice(value),
                    () => undefined,
                  );
                }}
              />
              {scope === 'step' ? (
                <AlertItem
                  variant="info"
                  data-testid="mail-wording-scope"
                  title={translate('Only for {step}', {
                    step: target.stepName ?? target.step,
                  })}
                  body={translate(
                    'Sent for every event of this step in place of the call\'s wording of "{kind}". The other steps keep the call\'s wording.',
                    { kind: mailType.label },
                  )}
                />
              ) : (
                <AlertItem
                  variant={stepOverride ? 'warning' : 'info'}
                  data-testid="mail-wording-scope"
                  title={translate('Shared by every step of this call')}
                  body={
                    stepOverride
                      ? translate(
                          'This is the wording of "{kind}" for every step and event of this call. {step} words the mail itself, so this wording is not sent for it.',
                          {
                            kind: mailType.label,
                            step: target.stepName ?? target.step,
                          },
                        )
                      : translate(
                          'This is the wording of "{kind}". Saving it changes that mail for every step and event of this call, not only this one. To word it for this step alone, choose "{step} only".',
                          {
                            kind: mailType.label,
                            step: target.stepName ?? target.step,
                          },
                        )
                  }
                />
              )}
            </div>
          )}
          {/* Only the call's own wording can be switched off: until it is
              saved, the portal's wording is sent and there is none. */}
          {override && (
            <BooleanGroup
              name="enabled"
              label={
                scope === 'step'
                  ? translate("Send this step's wording")
                  : translate("Send this call's wording")
              }
              description={
                scope === 'step'
                  ? translate(
                      "Switched off, the call's wording (or else the portal's) is sent and this one kept.",
                    )
                  : translate(
                      "Switched off, the portal's wording is sent and this one kept.",
                    )
              }
            />
          )}
          {/* Laid out as the portal's own template editor (Administration >
              Notifications): a tab per part, each the full width. */}
          <FixedHeightTabs
            items={[
              {
                value: 'subject',
                title: translate('Subject'),
                content: (
                  // A multi-line box, as the portal's template editor
                  // gives a subject: the wording runs long.
                  <TextGroup
                    name="subject"
                    required
                    rows={4}
                    maxLength={2000}
                  />
                ),
              },
              {
                value: 'text',
                title: translate('Plain text message'),
                content: (
                  <MonacoGroup
                    name="body_text"
                    required
                    language="django-html"
                    height={EDITOR_HEIGHT}
                  />
                ),
              },
              {
                value: 'html',
                title: translate('HTML message'),
                content: (
                  <MonacoGroup
                    name="body_html"
                    language="django-html"
                    height={EDITOR_HEIGHT}
                    description={translate(
                      'Values are escaped. Left empty, the plain text message is sent as HTML too.',
                    )}
                  />
                ),
              },
              {
                value: 'variables',
                title: translate('Available variables'),
                content: (
                  <div
                    className="overflow-y-auto"
                    style={{ maxHeight: EDITOR_HEIGHT }}
                  >
                    <VariablesTable mailType={mailType} />
                  </div>
                ),
              },
              {
                value: 'preview',
                title: translate('Preview'),
                content: (
                  <DraftPreview
                    callUuid={callUuid}
                    target={target}
                    forStep={scope === 'step'}
                  />
                ),
              },
            ]}
          />
          {footerSlot &&
            createPortal(
              <>
                {staff && (
                  <Link
                    state="support-notification-messages"
                    label={translate("Edit the portal's wording")}
                    className="me-1.5"
                  />
                )}
                {override && (
                  <BaseButton
                    variant="tertiary"
                    size="lg"
                    label={translate("Start from the portal's wording")}
                    onClick={() => {
                      form.change('subject', mailType.portal_wording.subject);
                      form.change(
                        'body_text',
                        mailType.portal_wording.body_text,
                      );
                      form.change(
                        'body_html',
                        mailType.portal_wording.body_html,
                      );
                    }}
                  />
                )}
                {override && (
                  <BaseButton
                    variant="danger"
                    size="lg"
                    label={translate('Reset to default')}
                    iconNode={<ArrowCounterClockwiseIcon weight="bold" />}
                    onClick={reset}
                  />
                )}
                <BaseButton
                  variant="tertiary"
                  size="lg"
                  label={translate('Send to me')}
                  iconNode={<PaperPlaneTiltIcon weight="bold" />}
                  pending={sending}
                  disabled={
                    sending ||
                    !values.subject?.trim() ||
                    !values.body_text?.trim()
                  }
                  disabledReason={translate(
                    'Give a subject and a text body to send it.',
                  )}
                  tooltip={translate(
                    'Mails this wording, on the example proposal, to your own address only.',
                  )}
                  onClick={() => sendToMe(values)}
                  data-testid="mail-wording-send-to-me"
                />
                <BaseButton
                  variant="primary"
                  size="lg"
                  className="min-w-dialog-action"
                  label={
                    scope === 'step'
                      ? translate('Save for this step')
                      : translate('Save for this call')
                  }
                  pending={submitting}
                  disabled={submitting || (Boolean(override) && pristine)}
                  disabledReason={
                    override && pristine
                      ? translate('Change the wording to enable saving.')
                      : undefined
                  }
                  onClick={() => handleSubmit()}
                  data-testid="mail-wording-save"
                />
              </>,
              footerSlot,
            )}
        </form>
      )}
    />
  );
};
