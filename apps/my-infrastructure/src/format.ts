import { formatDateTime } from 'waldur-i18n-runtime';

/** Megabytes (how OpenStack sizes come from the API) in GB, for people. */
export const formatGb = (megabytes?: number | null) =>
  megabytes == null ? undefined : `${Math.round(megabytes / 1024)} GB`;

/** "4 vCPU · 16 GB" for a flavor or an instance. */
export const formatSize = (cores?: number | null, ram?: number | null) =>
  [cores != null ? `${cores} vCPU` : null, formatGb(ram)]
    .filter(Boolean)
    .join(' · ');

/** Amounts in the deployment's currency and the app's language: the
 * shared formatter, as the other micro-apps use it. */
export { useFormatMoney } from 'waldur-shell';

/** "17 Nov 2026, 02:03" in the app's date locale (the portal's formatter). */
export const formatWhen = (iso?: string | null) =>
  iso ? formatDateTime(iso) : undefined;

/** "12 days", "3 hours": how long ago `iso` was, roughly. */
export const formatSince = (iso?: string | null, now = Date.now()) => {
  if (!iso) return undefined;
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h`;
  return `${Math.round(hours / 24)} days`;
};
