import { summarizeOptionValues as sharedSummarizeOptionValues } from 'waldur-marketplace';

import { ENV } from '@/core/config';

export { formatOptionSummary } from 'waldur-marketplace';
export type { OptionSummaryItem } from 'waldur-marketplace';

/** The shared summary, with this portal's currency. */
export const summarizeOptionValues = (
  offeringOptions: Parameters<typeof sharedSummarizeOptionValues>[0],
  attributes: Parameters<typeof sharedSummarizeOptionValues>[1],
) =>
  sharedSummarizeOptionValues(
    offeringOptions,
    attributes,
    ENV.plugins?.WALDUR_CORE?.CURRENCY_NAME,
  );
