import type { FeedbackReportStaff } from 'waldur-js-client';

// What the editor and the widget hold, where it is more specific than the
// waldur-js-client types.

export type FeedbackSentiment = 'positive' | 'negative' | 'idea';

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

export type { FeedbackCollectorPublic as FeedbackCollector } from 'waldur-js-client';

export interface FeedbackElement {
  selector: string;
  /** What the user sees, e.g. “Save changes” button; the selector is for staff. */
  label?: string;
  /** The page's breadcrumb trail when it was picked, e.g. Marketplace › Virtual machine. */
  page?: string;
  box: { x: number; y: number; width: number; height: number };
}

export interface FeedbackContext {
  route_name?: string;
  route_params?: Record<string, string>;
  path?: string;
  frontend_version?: string;
  browser?: string;
  viewport?: string;
  locale?: string;
  theme?: string;
  customer_uuid?: string;
  project_uuid?: string;
  sentry_event_id?: string;
  element?: FeedbackElement;
}

/** A report as the API returns it, with its page details typed. */
export type FeedbackReport = Omit<FeedbackReportStaff, 'context'> & {
  context: FeedbackContext;
};
