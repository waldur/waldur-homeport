/**
 * A uuid as the API writes it, without dashes, to compare two: they come
 * dashed from some fields and as bare hex from others. Empty for anything
 * that is not text.
 */
export const normalizeUuid = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/-/g, '').toLowerCase() : '';
