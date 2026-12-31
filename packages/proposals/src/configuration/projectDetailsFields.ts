import { translate } from 'waldur-i18n-runtime';
import { CallProposalFieldConfig } from 'waldur-js-client';

import { isCompleteScienceField } from '../applicationForm/scienceFields';
import { ProposalFieldName, ProposalFieldState } from '../types';

/**
 * Character limits of the Project details fields, mirroring the backend: name
 * is the model's `max_length`, description DESCRIPTION_LENGTH
 * (waldur_core.core.models), the description column's size, and summary
 * PROJECT_SUMMARY_LENGTH (proposal.models), and the contact emails the model's
 * `max_length`. The serializers refuse anything longer.
 */
export const PROPOSAL_FIELD_MAX_LENGTH = {
  name: 150,
  project_summary: 1000,
  description: 4096,
  contact_emails: 640,
} as const;

/** Fields the call can configure, in the order the form renders them. */
const CONFIGURABLE_FIELDS: ProposalFieldName[] = [
  'project_summary',
  'description',
  'science_fields',
  'supporting_documentation',
  'contact_emails',
];

/**
 * What the call asks for, defaulting to the pre-configuration behaviour.
 *
 * The default matters for more than old calls: the applicant form reads the
 * public call, and a request that has not resolved yet, or a deployment whose
 * backend predates the config, must still render a usable form rather than an
 * empty one.
 *
 * A science domain the call requires is asked for whatever the
 * project.science_domain feature says: the backend refuses the proposal
 * without one, so hiding it left a required field nobody could fill. One the
 * call merely offers follows the feature, as the project forms do, so a
 * deployment without science domains shows no picker on every proposal.
 *
 * Contact emails are not asked unless the call asks for them: they are copied
 * on the proposal's mail, and the backend refuses them while the call hides
 * them.
 */
export const getFieldStates = (
  config: CallProposalFieldConfig | undefined,
  scienceDomainsEnabled: boolean,
): Record<ProposalFieldName, ProposalFieldState> => {
  const scienceFields = config?.field_science_fields ?? 'optional';
  return {
    project_summary: config?.field_project_summary ?? 'required',
    description: config?.field_description ?? 'optional',
    science_fields:
      scienceFields === 'optional' && !scienceDomainsEnabled
        ? 'hidden'
        : scienceFields,
    supporting_documentation:
      config?.field_supporting_documentation ?? 'optional',
    contact_emails: config?.field_contact_emails ?? 'hidden',
  };
};

export const isFieldVisible = (
  states: Record<ProposalFieldName, ProposalFieldState>,
  field: ProposalFieldName,
): boolean => states[field] !== 'hidden';

export const isFieldRequired = (
  states: Record<ProposalFieldName, ProposalFieldState>,
  field: ProposalFieldName,
): boolean => states[field] === 'required';

/** Whether the call lets the applicant choose the project's length. */
export const asksForDuration = (call?: {
  allowed_duration_months?: number[] | null;
}): boolean => Boolean(call?.allowed_duration_months?.length);

/** Fields the Project details step tracks for its filled/total counter — the
 * ones actually rendered, so the count can reach its own total. */
/* `name` brackets every list below: it is always asked and always required —
 * it identifies the proposal and goes into the awarded project's name (see
 * getProposalProjectName).
 *
 * The project duration is asked only of a call that offers a list of lengths
 * (`allowed_duration_months`), and is then required. Elsewhere allocation
 * derives it from the subscriptions requested and the call's fixed duration
 * (see projectDuration.ts), so a field there would count towards a total the
 * applicant has no way to fill. */
export const getTrackedFields = (
  states: Record<ProposalFieldName, ProposalFieldState>,
  asksDuration = false,
): string[] => [
  'name',
  ...CONFIGURABLE_FIELDS.filter((field) => isFieldVisible(states, field)),
  ...(asksDuration ? [DURATION_FIELD] : []),
];

export const getRequiredFields = (
  states: Record<ProposalFieldName, ProposalFieldState>,
  asksDuration = false,
): string[] => [
  'name',
  ...CONFIGURABLE_FIELDS.filter((field) => isFieldRequired(states, field)),
  ...(asksDuration ? [DURATION_FIELD] : []),
];

export const DURATION_FIELD = 'requested_duration_months';

/**
 * How many supporting documents an application needs before it can be
 * submitted; 0 while the call does not require any. Mirrors
 * CallProposalFieldConfig.minimum_supporting_documents_for_call.
 */
export const getMinimumDocuments = (
  config: CallProposalFieldConfig | undefined,
): number =>
  config?.field_supporting_documentation === 'required'
    ? (config.minimum_supporting_documents ?? 1)
    : 0;

/**
 * Whether a Project details field counts as filled, for the step's
 * "{filled}/{total}" counter and for whether a required field still blocks
 * submission, so the two cannot disagree.
 *
 * The form value of supporting_documentation holds only files not yet
 * uploaded: Save as draft sends them and clears it, after which they live on
 * the proposal. Counting the form alone leaves the step short of its total,
 * and a call that requires documents never completes after a save.
 *
 * Supporting documentation is filled once it holds `minimumDocuments` (see
 * getMinimumDocuments), chosen and uploaded ones together.
 */
export const isProposalFieldFilled = (
  field: string,
  values: Record<string, any> | undefined,
  proposal?: { supporting_documentation?: unknown[] | null } | null,
  minimumDocuments = 0,
): boolean => {
  const value = values?.[field];
  if (field === 'supporting_documentation') {
    const count =
      (proposal?.supporting_documentation?.length ?? 0) + (value?.length ?? 0);
    return count >= Math.max(minimumDocuments, 1);
  }
  // A science field row not yet finished is not a field.
  if (field === 'science_fields') {
    return Array.isArray(value) && value.some(isCompleteScienceField);
  }
  return value && typeof value === 'object'
    ? Object.keys(value).length > 0
    : Boolean(value);
};

/** A number of months on its own, for the surfaces that only name the length. */
export const formatPrepaidMonths = (months: number): string =>
  months === 1
    ? translate('1 month')
    : translate('{count} months', { count: months });

/**
 * Whether a read-only view should render a configurable field.
 *
 * A field the call does not ask for is skipped — unless the proposal already
 * carries a value for it, which happens when the call dropped the field after
 * that proposal was written. Reviewers and managers keep seeing what an
 * applicant actually submitted; nothing new is offered for a question the call
 * no longer asks.
 */
export const shouldRenderField = (
  states: Record<ProposalFieldName, ProposalFieldState>,
  field: ProposalFieldName,
  value: unknown,
): boolean => {
  if (isFieldVisible(states, field)) {
    return true;
  }
  return Array.isArray(value) ? value.length > 0 : Boolean(value);
};
