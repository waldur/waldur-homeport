import { translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  ProposalChangeRequest,
  ProposalFieldLabels,
  ProposalWorkflowStepInstance,
} from 'waldur-js-client';

import { getFieldLabel } from '../configuration/proposalFieldCopy';

/** A Project details field is unlocked as `field:<name>`. */
const FIELD_PREFIX = 'field:';

export const fieldPart = (name: string) => `${FIELD_PREFIX}${name}`;

type ChangeRequestProposal = Pick<Proposal, 'state'> &
  Partial<Pick<Proposal, 'open_change_requests'>>;

/**
 * The changes asked of the applicant and not yet submitted, earliest first:
 * several steps of a stage may each ask at once.
 */
export const getOpenChangeRequests = (
  proposal: ChangeRequestProposal | undefined,
): ProposalChangeRequest[] =>
  proposal?.state === 'in_review' ? (proposal.open_change_requests ?? []) : [];

const sameUuid = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.replace(/-/g, '') === b.replace(/-/g, '');

/**
 * Whether `request` was made at `step`: with several steps of a stage
 * running at once, each waits on its own request only.
 */
const isRequestOfStep = (
  request: Pick<ProposalChangeRequest, 'step_uuid'> | null | undefined,
  step: Pick<ProposalWorkflowStepInstance, 'uuid'> | null | undefined,
): boolean => sameUuid(request?.step_uuid, step?.uuid);

/** The open request made at `step`, if it has one. */
export const getStepChangeRequest = (
  proposal: ChangeRequestProposal | undefined,
  step: Pick<ProposalWorkflowStepInstance, 'uuid'> | null | undefined,
): ProposalChangeRequest | null =>
  getOpenChangeRequests(proposal).find((request) =>
    isRequestOfStep(request, step),
  ) ?? null;

/**
 * Whether the applicant may edit `part` of the proposal now: every part of
 * a draft, and afterwards only what one of the open requests for changes
 * unlocks. Mirrors the backend's applicant_may_edit, which has the last word.
 */
export const isPartEditable = (
  proposal: ChangeRequestProposal | undefined,
  part: string,
): boolean => {
  if (!proposal) return false;
  if (proposal.state === 'draft') return true;
  return getOpenChangeRequests(proposal).some((request) =>
    request.unlocked_parts.includes(part),
  );
};

/** The part a field of the proposal's form belongs to. */
const partOfField = (name: string) =>
  name === 'supporting_documentation'
    ? 'documents'
    : name === 'users'
      ? 'team'
      : fieldPart(name);

/** Whether the applicant may edit a field of the form now (`isPartEditable`). */
export const isFieldEditable = (
  proposal: ChangeRequestProposal | undefined,
  name: string,
): boolean => isPartEditable(proposal, partOfField(name));

/** Whether any Project details field is unlocked by one of `requests`. */
export const anyFieldUnlocked = (requests: ProposalChangeRequest[]) =>
  requests.some((request) =>
    request.unlocked_parts.some((part) => part.startsWith(FIELD_PREFIX)),
  );

/** What a part is called, with the call's own `labels` where it has them. */
export const changeRequestPartLabel = (
  part: string,
  labels?: ProposalFieldLabels | null,
): string => {
  switch (part) {
    case fieldPart('name'):
      return getFieldLabel('name', labels);
    case fieldPart('project_summary'):
      return getFieldLabel('project_summary', labels);
    case fieldPart('description'):
      return getFieldLabel('description', labels);
    case fieldPart('science_fields'):
      return getFieldLabel('science_fields', labels);
    case fieldPart('requested_duration_months'):
      return translate('Project duration');
    case fieldPart('contact_emails'):
      return getFieldLabel('contact_emails', labels);
    case 'documents':
      return getFieldLabel('supporting_documentation', labels);
    case 'resources':
      return translate('Resource requests');
    case 'team':
      return translate('Project team');
    case 'compliance':
      return translate('Application form');
    case 'run_form':
      return translate('Form answers');
    case 'run_request':
      return translate('Requested end date and resources');
    default:
      return part;
  }
};
