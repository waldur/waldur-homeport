import {
  compareAward as sharedCompareAward,
  getAwardOptionLines as sharedGetAwardOptionLines,
} from 'waldur-proposals';

import { ENV } from '@/core/config';

// Shared with the micro-apps (waldur-proposals).
export {
  asCostRow,
  awardDiffers,
  AWARDED_RESOURCES_SECTION_ID,
  awardedResourcesKey,
  canEditAward,
  hasReachedAllocationDecision,
  hasReleasedAllocationDecision,
  isAwardDecisionOpen,
  isAwardSectionShown,
  isForbidden,
  pickOfferingLimits,
  useAwardedResources,
} from 'waldur-proposals';
export type { AwardComparisonRow } from 'waldur-proposals';

const getCurrency = () => ENV.plugins?.WALDUR_CORE?.CURRENCY_NAME;

/** The shared comparison, with this portal's currency. */
export const compareAward = (
  requests: Parameters<typeof sharedCompareAward>[0],
  awards: Parameters<typeof sharedCompareAward>[1],
) => sharedCompareAward(requests, awards, getCurrency());

/** The shared option lines, with this portal's currency. */
export const getAwardOptionLines = (
  row: Parameters<typeof sharedGetAwardOptionLines>[0],
) => sharedGetAwardOptionLines(row, getCurrency());
