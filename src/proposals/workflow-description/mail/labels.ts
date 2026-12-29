import type {
  CallWorkflowStep,
  RecipientEnum,
  TriggerEnum,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { getProposalStateOptions } from '@/proposals/utils';

/** Whether a rule mails the applicant: directly, or as whoever completes a
 * step the applicant completes. */
export const isApplicantAudience = (
  recipient: string,
  step?: Pick<CallWorkflowStep, 'completer'>,
) =>
  recipient === 'applicant' ||
  (recipient === 'responsible_role' && step?.completer === 'applicant');

/** Audiences a notification rule may address, in the matrix's order. */
export const RECIPIENTS = [
  'applicant',
  'responsible_role',
  'assigned_reviewers',
  'call_managers',
  'all_pool_reviewers',
  'panel_chair',
  'proposal_role',
  'proposal_role_lead',
  'offering_teams',
] as const satisfies readonly RecipientEnum[];

export const TRIGGERS = [
  'step_started',
  'step_completed',
  'step_rejected',
  'step_expired',
  'deadline_approaching',
  'changes_requested',
  'changes_submitted',
  'contribution_reopened',
  'contribution_submitted',
  'contribution_declined',
] as const satisfies readonly TriggerEnum[];

export const recipientLabel = (recipient: string): string =>
  ({
    applicant: translate('Applicant'),
    responsible_role: translate('Whoever completes the step'),
    assigned_reviewers: translate('Assigned reviewers'),
    call_managers: translate('Call managers'),
    all_pool_reviewers: translate('All pool reviewers'),
    panel_chair: translate('Panel chair and vice-chair'),
    proposal_role: translate('Evaluator role holders'),
    proposal_role_lead: translate('Evaluator role lead'),
    offering_teams: translate('Offering teams'),
  })[recipient] ?? recipient;

export const triggerLabel = (trigger: string, daysBefore?: number | null) => {
  const label =
    {
      step_started: translate('Step started'),
      step_completed: translate('Step completed'),
      step_rejected: translate('Step rejected'),
      step_expired: translate('Step expired'),
      deadline_approaching: translate('Deadline approaching'),
      changes_requested: translate('Changes requested'),
      changes_submitted: translate('Changes submitted'),
      contribution_reopened: translate('Contribution reopened'),
      contribution_submitted: translate('Contribution submitted'),
      contribution_declined: translate('Contribution declined'),
    }[trigger] ?? trigger;
  return daysBefore != null
    ? translate('{trigger} ({when})', {
        trigger: label,
        when: daysBeforeLabel(daysBefore),
      })
    : label;
};

/** "1 day before", "3 days before": a deadline reminder's lead time. */
export const daysBeforeLabel = (days: number): string =>
  days === 1
    ? translate('1 day before')
    : translate('{days} days before', { days });

/** Whom a sent mail addressed, as it was logged: a rule's audience, an
 * evaluator role as `proposal_role:<key>`, or the contributor of a step. The
 * role is named by its key, the only name logged: two roles may have been
 * mailed about the same event. */
export const audienceLabel = (audience: string): string => {
  const [recipient, role] = audience.split(':');
  const label =
    recipient === 'contributor'
      ? translate('Contributor')
      : recipient === 'approver'
        ? translate('Approver')
        : recipientLabel(recipient);
  return role
    ? translate('{audience} ({role})', {
        audience: label,
        role: role.replace(/_/g, ' '),
      })
    : label;
};

/** The mail's own events, which no notification rule reacts to. */
const otherMailLabel = (trigger: string): string | undefined =>
  ({
    changes_lapsed: translate('Changes not submitted in time'),
    contribution_delegated: translate('Contribution handed to someone'),
    contribution_accepted: translate('Handed contribution accepted'),
    contribution_revoked: translate('Handed contribution withdrawn'),
    approval_requested: translate('Approval requested'),
    approval_due: translate('Approval due soon'),
    contribution_approved: translate('Contribution approved'),
    award_decided: translate('Conditions of an award'),
    review_closed: translate('Step completed without the review'),
    role_assigned: translate('Evaluator role assigned'),
    role_revoked: translate('Evaluator role removed'),
    manager_changed: translate('Proposal handed over'),
  })[trigger];

/** What a mail about a step or an evaluator can be sent on. */
export const MAIL_TRIGGERS = [
  ...TRIGGERS,
  'changes_lapsed',
  'contribution_delegated',
  'contribution_accepted',
  'contribution_revoked',
  'approval_requested',
  'approval_due',
  'contribution_approved',
  'award_decided',
  'review_closed',
  'role_assigned',
  'role_revoked',
  'manager_changed',
] as const;

/** What a sent mail was about: the state it announced for a proposal's own
 * mail, the event for a step's, else the mail's name. */
export const mailLabel = ({
  template,
  trigger,
}: {
  template?: string;
  trigger?: string | null;
}): string => {
  if (template === 'new_proposal_submitted') {
    return translate('New proposal submitted');
  }
  const state = getProposalStateOptions().find(
    (option) => option.value === trigger,
  );
  if (state) {
    return translate('Proposal {state}', { state: state.label.toLowerCase() });
  }
  if (trigger) return otherMailLabel(trigger) ?? triggerLabel(trigger);
  return (template ?? '')
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
};

export const sourceLabel = (source: string): string =>
  ({
    step: translate('Customized for this step'),
    call: translate('Customized for this call'),
    portal: translate("Portal's wording"),
    default: translate('Default wording'),
  })[source] ?? source;
