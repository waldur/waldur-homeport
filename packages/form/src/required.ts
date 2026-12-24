import { translate } from 'waldur-i18n-runtime';

export const required = (value: any) =>
  value || [0, false].includes(value)
    ? undefined
    : translate('This field is required.');

/** For free text: spaces alone are no answer, as the backend trims them. */
export const requiredText = (value?: string | null) => required(value?.trim());

export const requiredArray = (value) =>
  Array.isArray(value) && value.length
    ? undefined
    : translate('This field is required.');
