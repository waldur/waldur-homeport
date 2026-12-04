import { useQuery } from '@tanstack/react-query';
import {
  AmountOptions,
  formatAmount,
  getDateLocale,
} from 'waldur-i18n-runtime';
import { fetchRuntimeConfig } from 'waldur-runtime-config';

const DEFAULT_CURRENCY = 'EUR';

/** The deployment's currency (`CURRENCY_NAME`), as the portal shows prices;
 * undefined until the runtime config has loaded. */
export const useCurrency = () =>
  useQuery({
    queryKey: ['waldur-shell', 'currency'],
    // A failed config still prices: in the default currency, as before.
    queryFn: async () => {
      try {
        const config = await fetchRuntimeConfig();
        return (
          (config.plugins?.WALDUR_CORE?.CURRENCY_NAME as string) ||
          DEFAULT_CURRENCY
        );
      } catch {
        return DEFAULT_CURRENCY;
      }
    },
    staleTime: Infinity,
  }).data;

/**
 * An amount in `currency`, in the app's number format; undefined for no
 * amount. A currency name that is not an ISO code ("credits") follows the
 * amount instead.
 */
export const formatMoney = (
  amount: number | string | null | undefined,
  currency = DEFAULT_CURRENCY,
) => {
  if (amount == null || amount === '') {
    return undefined;
  }
  const value = Number(amount);
  if (Number.isNaN(value)) {
    return undefined;
  }
  try {
    // In the app's language, like its dates, not the browser's.
    return new Intl.NumberFormat(getDateLocale(), {
      style: 'currency',
      currency,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
};

/** `formatMoney` in the deployment's currency; nothing until that is known,
 * so an amount never shows in a currency it is not in. */
export const useFormatMoney = () => {
  const currency = useCurrency();
  return (amount?: number | string | null) =>
    currency ? formatMoney(amount, currency) : undefined;
};

/**
 * `formatAmount` in the deployment's currency, as the portal shows prices
 * (three or four decimals for small amounts, "€1.2k" when shortened);
 * nothing until the currency is known.
 */
export const useFormatAmount = () => {
  const currency = useCurrency();
  return (amount?: number | string | null, options?: AmountOptions) =>
    currency ? formatAmount(amount, currency, options) : undefined;
};
