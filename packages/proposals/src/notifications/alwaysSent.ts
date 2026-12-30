import { translate } from 'waldur-i18n-runtime';
import type { WorkflowDescriptionAlwaysSent } from 'waldur-js-client';

import { actorLabel } from '../workflow-description/summary';

import type { MailTarget } from './queries';

/** A mail the call sends without a rule, by its event. */
export const alwaysSentLabel = (event: string): string =>
  ({
    proposal_decided: translate('Proposal accepted or rejected'),
    proposal_cancelled: translate('Proposal canceled'),
    draft_carried_over: translate('Draft carried over to the next round'),
    submission_deadline_approaching: translate(
      'Submission deadline approaching',
    ),
    proposal_submitted: translate('Proposal submitted'),
    proposal_withdrawn: translate('Proposal withdrawn'),
    review_submitted: translate('Review submitted'),
    review_declined: translate('Review declined'),
    reviews_completed: translate('All reviews in'),
    round_adopted: translate("Round's results adopted"),
    round_cutoff: translate('Round cut-off'),
    offering_request_decided: translate('Offering request decided'),
    offering_requested: translate('Offering requested from its provider'),
    assignment_batch_expired: translate('Assignment batch expired'),
    pool_invitation_expired: translate('Reviewer pool invitation expired'),
    review_assigned: translate('Review assigned'),
    review_deadline_approaching: translate('Review deadline approaching'),
    proposal_decided_for_reviewer: translate('Decision on a reviewed proposal'),
    round_started: translate('Round started'),
    pool_invitation: translate('Reviewer pool invitation'),
    assignment_batch_sent: translate('Assignment batch sent'),
    assignment_expiring: translate('Assignment expiring'),
    evaluator_role_changed: translate('Evaluator role given or taken away'),
    manager_changed: translate('Proposal handed over'),
    contribution_delegated: translate('Contribution handed on'),
    change_request: translate('Request for changes'),
    changes_submitted: translate('Changes submitted'),
    contribution_approval: translate('Approval of a contribution'),
    reviews_closed: translate('Step completed without a review'),
    round_step_opened: translate('Round step opened'),
    round_report_requested: translate('Round report requested'),
    round_report_due: translate('Round report due'),
    offering_round_opened: translate('Round opened, to the offering team'),
    offering_team_digest: translate("Daily digest of the offering team's work"),
    call_offering_terms_changed: translate(
      'What the call asks of the offering changed',
    ),
    conflict_reported: translate('Conflict of interest reported'),
    expert_assignments_activated: translate(
      'Expert contract signed, work opened',
    ),
    award_conditions: translate('Conditions of an award'),
    award_items_declined: translate('Applicant declined part of the award'),
    award_provision_failed: translate('Awarded item could not be provisioned'),
    call_manager_message: translate(
      "A call manager's own message to chosen proposals",
    ),
  })[event] ?? event;

/** One mail of an event that sends several. */
export const mailTypeLabel = (key: string): string =>
  ({
    'workflow_step_event:applicant': translate('To the applicant'),
    'workflow_step_event:call_team': translate('To the call team'),
    proposal_role_assigned: translate('Role given'),
    proposal_role_revoked: translate('Role taken away'),
  })[key] ?? translate('Mail');

/** Whom the mail goes to, for the middle of a sentence. */
export const alwaysSentAudience = (row: WorkflowDescriptionAlwaysSent) =>
  row.audience
    .map((kind) =>
      kind === 'step_actor' ? translate("the step's actor") : actorLabel(kind),
    )
    .join(', ');

/** Why no call may switch the mail off. */
export const alwaysSentReason = (event: string): string =>
  ({
    offering_team_digest: translate(
      'One digest covers the work of several calls, so no single call switches it off.',
    ),
    call_manager_message: translate(
      'Sent only when a call manager writes one, so there is nothing to switch off.',
    ),
  })[event] ??
  translate(
    'Tells people that a step waits for them, or no longer does, so every call sends it.',
  );

/** A mail of the row to open, and what to call it. */
export interface AlwaysSentMail {
  key: string;
  /** The mail alone, where the row is named already. */
  label: string;
  /** The mail in full, for a title. */
  title: string;
  target: MailTarget;
}

/** The mails of the row: one, unless its event sends several. A mail no call
 * may word has no mail type, and is named by its event alone. */
export const alwaysSentMails = (
  row: WorkflowDescriptionAlwaysSent,
): AlwaysSentMail[] => {
  const name = alwaysSentLabel(row.event);
  if (!row.mail_types.length) {
    return [
      {
        key: row.event,
        label: translate('Mail'),
        title: name,
        target: { event: row.event },
      },
    ];
  }
  const several = row.mail_types.length > 1;
  return row.mail_types.map((key) => {
    const [mailType, variant = ''] = key.split(':');
    const label = several ? mailTypeLabel(key) : translate('Mail');
    return {
      key,
      label,
      title: several
        ? translate('{mail}: {part}', { mail: name, part: label })
        : name,
      target: { event: row.event, mailType, variant },
    };
  });
};
