import { useQuery } from '@tanstack/react-query';
import { getDateLocale } from 'waldur-i18n-runtime';
import { fetchRuntimeConfig } from 'waldur-runtime-config';

import { QUERY_KEY } from './queries';

/** Megabytes (how OpenStack sizes come from the API) in GB, for people. */
export const formatGb = (megabytes?: number | null) =>
  megabytes == null ? undefined : `${Math.round(megabytes / 1024)} GB`;

/** "4 vCPU · 16 GB" for a flavor or an instance. */
export const formatSize = (cores?: number | null, ram?: number | null) =>
  [cores != null ? `${cores} vCPU` : null, formatGb(ram)]
    .filter(Boolean)
    .join(' · ');

/** The deployment's currency, as the portal shows prices. */
const useCurrency = () =>
  useQuery({
    queryKey: [QUERY_KEY, 'currency'],
    queryFn: async () => {
      const config = await fetchRuntimeConfig();
      return (config.plugins?.WALDUR_CORE?.CURRENCY_NAME as string) || 'EUR';
    },
    staleTime: Infinity,
  }).data;

export const useFormatMoney = () => {
  const currency = useCurrency();
  return (amount?: number | string | null) => {
    if (amount == null || amount === '') {
      return undefined;
    }
    const value = Number(amount);
    if (Number.isNaN(value)) {
      return undefined;
    }
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currency ?? 'EUR',
      }).format(value);
    } catch {
      // A currency name that is not an ISO code: show it after the amount.
      return `${value.toFixed(2)} ${currency}`;
    }
  };
};

/** "17 Nov 2026, 02:03" in the viewer's language. */
export const formatWhen = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString(getDateLocale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : undefined;

/** "12 days", "3 hours": how long ago `iso` was, roughly. */
export const formatSince = (iso?: string | null, now = Date.now()) => {
  if (!iso) return undefined;
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.round(hours / 24)} days`;
};
