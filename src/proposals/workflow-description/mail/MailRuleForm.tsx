import { useQueryClient } from '@tanstack/react-query';
import { FORM_ERROR } from 'final-form';
import { FC, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Form, FormSpy } from 'react-final-form';
import {
  CallWorkflowStep,
  callWorkflowStepNotificationRulesCreate,
  callWorkflowStepNotificationRulesDestroy,
  callWorkflowStepNotificationRulesPartialUpdate,
  CallWorkflowStepNotificationRule,
} from 'waldur-js-client';

import { AlertItem, BaseButton } from 'waldur-ui';

import {
  composeValidators,
  validateEmails,
  validateMaxLength,
} from '@/core/validators';
import { BooleanGroup, NumberGroup, SelectGroup, StringGroup } from '@/form';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useCallProposalRoles } from '@/proposals/proposal-roles/queries';
import { callWorkflowStepsKey } from '@/proposals/workflow/queries';
import { useNotify } from '@/store/notify';

import {
  callWorkflowCheckKey,
  callWorkflowDescriptionKey,
  callWorkflowHistoryKey,
} from '../queries';

import { fieldErrors } from './errors';
import { RECIPIENTS, recipientLabel, TRIGGERS, triggerLabel } from './labels';
import { stepRulesKey, useProposalTeamRoles } from './queries';

export interface RuleValues {
  trigger: string;
  recipient: string;
  days_before?: number | null;
  is_enabled: boolean;
  proposal_role?: string | null;
  notified_proposal_roles: string[];
  extra_emails?: string | null;
}

/** The model's `max_length` of the rule's extra addresses. */
const EXTRA_EMAILS_MAX_LENGTH = 640;
// Checked, not capped with the native `maxLength`, which would cut a pasted
// list short and could leave a wrong address that still reads as one.
const validateExtraEmails = composeValidators(
  validateEmails,
  validateMaxLength(EXTRA_EMAILS_MAX_LENGTH),
);

const NAMES_ROLE = ['proposal_role', 'proposal_role_lead'];
const RULE_FIELDS = [
  'trigger',
  'recipient',
  'days_before',
  'is_enabled',
  'proposal_role',
  'notified_proposal_roles',
  'extra_emails',
];

const ruleSubmissionErrors = (error: unknown): Record<string, string> => {
  const errors = fieldErrors(error, RULE_FIELDS);
  if (!errors[FORM_ERROR]) {
    errors[FORM_ERROR] =
      Object.values(errors).join(' ') || translate('The rule was refused.');
  }
  return errors;
};

const isApplicantAudience = (recipient: string, step?: CallWorkflowStep) =>
  recipient === 'applicant' ||
  (recipient === 'responsible_role' && step?.completer === 'applicant');

/** The keys under which a step's mail is cached, refreshed on a change. */
const ruleQueryKeys = (callUuid: string, stepKey: string) => [
  stepRulesKey(callUuid, stepKey),
  callWorkflowDescriptionKey(callUuid),
  callWorkflowCheckKey(callUuid),
  callWorkflowHistoryKey(callUuid),
  callWorkflowStepsKey(callUuid),
  ['callMailPreview', callUuid],
];

/**
 * A notification rule of the step: the event, who is told, and whether it
 * is on. Cancel and Save go to `footerSlot`, always in sight; `onDone` is
 * called with the rule's uuid once saved, and with nothing on Cancel.
 */
export const RuleForm: FC<{
  callUuid: string;
  step: CallWorkflowStep;
  rule?: CallWorkflowStepNotificationRule;
  defaults?: Partial<RuleValues>;
  footerSlot: HTMLElement | null;
  onDone(saved?: string): void;
  /** Told whether the form holds changes not saved yet. */
  onDirtyChange?(dirty: boolean): void;
}> = ({
  callUuid,
  step,
  rule,
  defaults,
  footerSlot,
  onDone,
  onDirtyChange,
}) => {
  const formRef = useRef<HTMLFormElement>(null);
  // The form replaces the list: focus its first field, which a keyboard
  // user would otherwise have to find.
  useEffect(() => {
    const first = formRef.current?.querySelector<HTMLElement>(
      'input:not([type="hidden"]), button, select, textarea',
    );
    first?.focus();
  }, []);
  const queryClient = useQueryClient();
  const { showSuccess } = useNotify();
  const { data: evaluatorRoles = [] } = useCallProposalRoles(callUuid);
  const { data: teamRoles = [] } = useProposalTeamRoles();
  const initialValues = useMemo<RuleValues>(
    () =>
      rule
        ? {
            trigger: rule.trigger,
            recipient: rule.recipient,
            days_before: rule.days_before,
            is_enabled: rule.is_enabled ?? true,
            proposal_role: rule.proposal_role ?? null,
            notified_proposal_roles: rule.notified_proposal_roles ?? [],
            extra_emails: rule.extra_emails ?? '',
          }
        : {
            trigger: 'step_started',
            recipient: 'call_managers',
            days_before: null,
            is_enabled: true,
            proposal_role: null,
            notified_proposal_roles: [],
            extra_emails: '',
            ...defaults,
          },
    [rule, defaults],
  );

  const onSubmit = async (values: RuleValues) => {
    const body = {
      trigger: values.trigger as any,
      recipient: values.recipient as any,
      days_before:
        values.trigger === 'deadline_approaching'
          ? (values.days_before ?? null)
          : null,
      is_enabled: values.is_enabled,
      proposal_role: NAMES_ROLE.includes(values.recipient)
        ? (values.proposal_role ?? null)
        : null,
      notified_proposal_roles: isApplicantAudience(values.recipient, step)
        ? values.notified_proposal_roles
        : [],
      // An emptied field is left out of the values: sent empty, it clears
      // the addresses.
      extra_emails: values.extra_emails ?? '',
    };
    let saved: string | undefined;
    try {
      if (rule) {
        await callWorkflowStepNotificationRulesPartialUpdate({
          path: { uuid: rule.uuid },
          body,
        });
        saved = rule.uuid;
      } else {
        const response = await callWorkflowStepNotificationRulesCreate({
          body: { ...body, workflow_step: step.uuid },
        });
        saved = response.data?.uuid;
      }
    } catch (error) {
      return ruleSubmissionErrors(error);
    }
    await Promise.all(
      ruleQueryKeys(callUuid, step.key).map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
    showSuccess(
      rule ? translate('Notification rule updated.') : translate('Rule added.'),
    );
    onDone(saved);
  };

  return (
    <Form<RuleValues>
      onSubmit={onSubmit}
      initialValues={initialValues}
      render={({ handleSubmit, values, submitting, submitError, pristine }) => (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          data-testid="mail-rule-form"
        >
          {onDirtyChange && (
            <FormSpy
              subscription={{ dirty: true }}
              onChange={({ dirty }) => onDirtyChange(dirty)}
            />
          )}
          {submitError && (
            <AlertItem variant="error" title={submitError} className="mb-3" />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
            <div>
              <SelectGroup
                name="trigger"
                label={translate('Event')}
                simpleValue
                options={TRIGGERS.map((value) => ({
                  value,
                  label: triggerLabel(value),
                }))}
                isClearable={false}
              />
            </div>
            <div>
              <SelectGroup
                name="recipient"
                label={translate('Audience')}
                simpleValue
                options={RECIPIENTS.map((value) => ({
                  value,
                  label: recipientLabel(value),
                }))}
                isClearable={false}
              />
            </div>
          </div>
          {values.trigger === 'deadline_approaching' && (
            <NumberGroup
              name="days_before"
              label={translate('Days before the deadline')}
              min={0}
              max={365}
            />
          )}
          {NAMES_ROLE.includes(values.recipient) && (
            <SelectGroup
              name="proposal_role"
              label={translate('Evaluator role')}
              simpleValue
              options={evaluatorRoles.map((role) => ({
                value: role.uuid,
                label: role.name,
              }))}
            />
          )}
          {isApplicantAudience(values.recipient, step) && (
            <SelectGroup
              name="notified_proposal_roles"
              label={translate('Proposal roles told')}
              description={translate(
                'Empty tells the proposal creator and its whole team.',
              )}
              simpleValue
              isMulti
              options={teamRoles.map((role) => ({
                value: role.name,
                label: role.description || role.name,
              }))}
            />
          )}
          <StringGroup
            name="extra_emails"
            label={translate('Extra email addresses')}
            placeholder={translate('Enter email addresses separated by commas')}
            description={
              isApplicantAudience(values.recipient, step)
                ? translate(
                    'Comma-separated addresses copied (Cc) on the mail to the applicant, such as a shared mailbox. An address the mail already reaches is not added again. Nothing is sent when the rule reaches nobody.',
                  )
                : translate(
                    'Comma-separated addresses that each receive their own copy of the mail, such as a shared mailbox. An address the mail already reaches is not mailed again. Nothing is sent when the rule reaches nobody.',
                  )
            }
            showCharacterCount
            validate={validateExtraEmails}
          />
          <BooleanGroup name="is_enabled" label={translate('Enabled')} />
          {footerSlot &&
            createPortal(
              <>
                <BaseButton
                  variant="tertiary"
                  size="lg"
                  className="min-w-dialog-action"
                  label={translate('Cancel')}
                  onClick={() => onDone()}
                />
                <BaseButton
                  variant="primary"
                  size="lg"
                  className="min-w-dialog-action"
                  label={rule ? translate('Save rule') : translate('Add rule')}
                  pending={submitting}
                  disabled={submitting || (Boolean(rule) && pristine)}
                  disabledReason={
                    rule && pristine
                      ? translate('Change a value to enable saving.')
                      : undefined
                  }
                  onClick={() => handleSubmit()}
                  data-testid="mail-rule-save"
                />
              </>,
              footerSlot,
            )}
        </form>
      )}
    />
  );
};

/**
 * Deletes a rule of the step once the user confirms it. Resolves to whether
 * the rule is gone.
 */
export const useDeleteRule = (callUuid: string, stepKey: string) => {
  const queryClient = useQueryClient();
  const { confirm } = useModal();
  const { showSuccess, showErrorResponse } = useNotify();
  return async (rule: CallWorkflowStepNotificationRule): Promise<boolean> => {
    try {
      await confirm(
        translate('Delete rule'),
        translate('Stop mailing {audience} when {event}?', {
          audience: recipientLabel(rule.recipient),
          event: triggerLabel(rule.trigger, rule.days_before).toLowerCase(),
        }),
        { forDeletion: true },
      );
    } catch {
      return false;
    }
    try {
      await callWorkflowStepNotificationRulesDestroy({
        path: { uuid: rule.uuid },
      });
    } catch (error) {
      showErrorResponse(error, translate('Unable to delete the rule.'));
      return false;
    }
    await Promise.all(
      ruleQueryKeys(callUuid, stepKey).map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
    showSuccess(translate('Rule deleted.'));
    return true;
  };
};
