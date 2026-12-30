import { expect, it } from 'vitest';

import { normalizeUuid } from './normalizeUuid';

it('writes a uuid as the API does, and nothing for what is not one', () => {
  expect(normalizeUuid('C4000000-0000-0000-0000-00000000000A')).toBe(
    'c400000000000000000000000000000a',
  );
  expect(normalizeUuid('c400')).toBe('c400');
  expect(normalizeUuid(undefined)).toBe('');
  expect(normalizeUuid(null)).toBe('');
  expect(normalizeUuid(7)).toBe('');
});
