import { translate } from 'waldur-i18n-runtime';

const isBlank = (value: unknown) =>
  value === null || value === undefined || value === '';

/** A count field's value as the API takes it: a number, or null for none. */
export const toCountLimit = (value: unknown): number | null =>
  isBlank(value) ? null : Number(value);

/** The options of a select question the editor holds, without blank rows. */
const filledOptions = (options: unknown): string[] =>
  Array.isArray(options)
    ? options.filter(
        (option): option is string =>
          typeof option === 'string' && option.trim() !== '',
      )
    : [];

/**
 * A minimum count above the question's maximum, as the server refuses it:
 * equal counts are allowed, and either may be left out.
 */
export const minNotAboveMax =
  (maxField: 'max_selections' | 'max_files_count') =>
  (value: unknown, allValues: Record<string, unknown>) =>
    !isBlank(value) &&
    !isBlank(allValues?.[maxField]) &&
    Number(value) > Number(allValues[maxField])
      ? translate('The minimum cannot be greater than the maximum.')
      : undefined;

/** A minimum of options above the number of options there are to choose. */
export const minSelectionsWithinOptions = (
  value: unknown,
  allValues: Record<string, unknown>,
) => {
  const count = filledOptions(allValues?.options).length;
  return !isBlank(value) && count > 0 && Number(value) > count
    ? translate('There are only {count} options to choose from.', { count })
    : undefined;
};

/** A count of at least one, as the server takes it. */
export const positiveCount = (value: unknown) =>
  !isBlank(value) && !(Number(value) >= 1)
    ? translate('Enter a number of at least 1.')
    : undefined;

const YES_NO = ['yes', 'no'];

/**
 * Whether a select question's options are just Yes and No, in English or in
 * the editor's language: a question a Yes/No (boolean) question asks better,
 * since a multi-select lets both be chosen.
 */
export const isYesNoOptions = (options: unknown): boolean => {
  const labels = filledOptions(options).map((option) =>
    option.trim().toLowerCase(),
  );
  if (labels.length !== 2) return false;
  const yes = new Set([YES_NO[0], translate('Yes').toLowerCase()]);
  const no = new Set([YES_NO[1], translate('No').toLowerCase()]);
  return (
    (yes.has(labels[0]) && no.has(labels[1])) ||
    (no.has(labels[0]) && yes.has(labels[1]))
  );
};
