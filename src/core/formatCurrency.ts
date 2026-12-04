import { formatAmount, formatCurrency } from 'waldur-i18n-runtime';

import { ENV } from '@/core/config';

// Shared with the micro-apps (waldur-i18n-runtime).
export { formatCurrency };

/** An amount in the deployment's currency: see formatAmount. */
export const defaultCurrency = (
  value,
  shorten = false,
  signed = false,
): string | null | undefined =>
  formatAmount(value, ENV.plugins.WALDUR_CORE.CURRENCY_NAME, {
    shorten,
    signed,
  });
