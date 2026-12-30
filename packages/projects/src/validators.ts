import { translate } from 'waldur-i18n-runtime';

// Small field validators the wizard needs, as the portal's
// `@/core/validators` writes them.

/** Runs the validators in turn and returns the first error. */
export const composeValidators =
  (...validators) =>
  (value, allValues?, meta?) =>
    validators.reduce(
      (error, validator) => error || validator(value, allValues, meta),
      undefined,
    );

// Cross-field checks for a start_date/end_date pair held as ISO dates
// (yyyy-MM-dd), which compare correctly as strings.
export const startBeforeEnd = (value, allValues?) =>
  value && allValues?.end_date && value > allValues.end_date
    ? translate('Start date must not be after the end date.')
    : undefined;

export const endAfterStart = (value, allValues?) =>
  value && allValues?.start_date && value < allValues.start_date
    ? translate('End date must not be before the start date.')
    : undefined;

/** The length the backend sees: Python's len() counts code points. */
const countCharacters = (value: string | undefined) =>
  value ? Array.from(value).length : 0;

export const validateMaxLength = (maxLength: number) => (value: string) =>
  countCharacters(value) > maxLength
    ? translate('Must be {max} characters or less.', { max: maxLength })
    : undefined;

/** One address. */
export const validateEmail = (value?: string) =>
  value && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value)
    ? translate('Invalid email address')
    : undefined;

/** Each address of a comma-separated list, or of an array, is one. */
export const validateEmails = (value: string | string[] | null | undefined) => {
  const emailRegex = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/;
  const entries = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [];
  for (const entry of entries) {
    const trimmed = entry.trim();
    if (trimmed && !emailRegex.test(trimmed)) {
      return translate('Invalid email: {email}', { email: trimmed });
    }
  }
  return undefined;
};
