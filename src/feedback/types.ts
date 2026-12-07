import type { FeedbackReportStaff } from 'waldur-js-client';

import type { FeedbackContext } from 'waldur-feedback';

// What the editor and the widget hold, where it is more specific than the
// waldur-js-client types; the widget's own are in waldur-feedback.

export type FeedbackReportState =
  'new' | 'triaged' | 'planned' | 'done' | 'wont_fix' | 'duplicate';

export type FeedbackUserKind = 'staff' | 'support' | 'regular';

interface NamedRef {
  uuid: string;
  name: string;
}

/**
 * One audience rule: a user matches it when every condition that is set
 * matches. Collectors and surveys hold a list of them, matched with OR.
 */
export interface FeedbackAudienceRule {
  uuid?: string;
  roles?: NamedRef[];
  customers?: NamedRef[];
  offerings?: NamedRef[];
  // Picked in the editor as users, read back from the API as {uuid, name}.
  users?: { uuid: string; name?: string; full_name?: string; email?: string }[];
  user_kinds?: FeedbackUserKind[];
  user_email_patterns?: string[];
  user_affiliations?: string[];
  user_identity_sources?: string[];
  user_nationalities?: string[];
  user_organization_types?: string[];
  user_assurance_levels?: string[];
}

/** A report as the API returns it, with its page details typed. */
export type FeedbackReport = Omit<FeedbackReportStaff, 'context'> & {
  context: FeedbackContext;
};
