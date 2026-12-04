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
