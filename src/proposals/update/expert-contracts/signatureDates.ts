import { formatISODate } from '@/core/dateUtils';
import { translate } from '@/i18n';

/** Today, as the date pickers bound a signature date: none lies ahead. */
export const todayISO = () => formatISODate(new Date());

/** A signature is recorded once it is made, never ahead of today. */
export const notInFuture = (value?: string | Date | null) =>
  value && formatISODate(value) > todayISO()
    ? translate('A signature date cannot be in the future.')
    : undefined;
