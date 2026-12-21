import type {
  ProposalFieldMetadata as SdkProposalFieldMetadata,
  ProposalFieldStateEnum,
} from 'waldur-js-client';

/**
 * What the components need of a proposal: its uuid. The apps hold richer
 * proposal objects (the SDK's Proposal, the portal's own type); any of them
 * fits.
 */
export interface ProposalRef {
  uuid: string;
}

/** How a call treats one Project details field on the submission form.
 * Generated from the backend's single ProposalFieldStates choice set. */
export type ProposalFieldState = ProposalFieldStateEnum;

/** Configurable Project details fields. `name` is not configurable: it names
 * the proposal and forms part of the awarded project's name. The project
 * duration is not a field at all — allocation derives it (see projectDuration.ts).
 *
 * Narrower than the SDK's `field: string`, which OpenAPI cannot express: the
 * label maps in the UI are keyed on exactly these. */
export type ProposalFieldName =
  | 'project_summary'
  | 'description'
  | 'science_fields'
  | 'supporting_documentation'
  | 'contact_emails';

/** Consumers a field feeds, as reported by the backend. Labels are translated
 * in the UI rather than sent over the wire; likewise narrower than the SDK's
 * `usage: string[]`. */
export type ProposalFieldUsage =
  | 'applicant_form'
  | 'reviewer_comment'
  | 'reviewer_matching'
  | 'manager_lists'
  | 'ai_assistant'
  | 'export_import'
  | 'applicant_mail_copies';

/** The generated row, with its loose string fields narrowed to the unions the
 * UI switches on. */
export interface ProposalFieldMetadata extends Omit<
  SdkProposalFieldMetadata,
  'field' | 'allowed_states' | 'usage'
> {
  field: ProposalFieldName;
  /** Omits 'required' once the call has proposals — see locked_reason. */
  allowed_states: ProposalFieldState[];
  usage: ProposalFieldUsage[];
}
