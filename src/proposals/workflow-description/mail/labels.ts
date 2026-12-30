import {
  recipientLabel,
  triggerLabel,
  TRIGGERS,
} from 'waldur-proposals/src/notifications/labels';

import { translate } from '@/i18n';
import { getProposalStateOptions } from '@/proposals/utils';

// The labels of the notification rules, which the Call designer app shares.
// Those of the mail a round has sent stay here.
export * from 'waldur-proposals/src/notifications/labels';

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
