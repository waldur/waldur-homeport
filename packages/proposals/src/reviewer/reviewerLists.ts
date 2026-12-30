import type { QueryKey } from '@tanstack/react-query';

/** The tables of a reviewer's own profile, by what they list. */
export const REVIEWER_TABLES = {
  affiliations: 'reviewerAffiliationsList',
  expertise: 'reviewerExpertiseList',
  publications: 'reviewerPublicationsList',
} as const;

/** The query one of those tables reads its rows with, to have it read them
 * again after a change made outside it. */
export const reviewerListKey = (
  list: keyof typeof REVIEWER_TABLES,
): QueryKey => ['table', REVIEWER_TABLES[list]];
