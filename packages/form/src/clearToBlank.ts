/**
 * `parse` for controls whose column is a non-nullable `CharField(blank=True)`.
 *
 * Selects hand back `null` when cleared and React Final Form parses an emptied
 * text input to `undefined`; the first is rejected with "This field may not be
 * null.", and the second is dropped by `JSON.stringify` so the update silently
 * keeps the old value. A blank string is what those columns actually accept.
 */
export const clearToBlank = (value: any) => value ?? '';
