import { getRequestOptionSummary as sharedGetRequestOptionSummary } from 'waldur-proposals';

import { ENV } from '@/core/config';

export { isRequestComplete } from 'waldur-proposals';

/** The shared summary, with this portal's currency. */
export const getRequestOptionSummary = (
  row: Parameters<typeof sharedGetRequestOptionSummary>[0],
) =>
  sharedGetRequestOptionSummary(row, ENV.plugins?.WALDUR_CORE?.CURRENCY_NAME);
