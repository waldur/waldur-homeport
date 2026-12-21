import { beforeEach, describe, expect, it } from 'vitest';

import {
  isSafeReturnPath,
  rememberOrcidReturn,
  takeOrcidReturn,
} from './orcidReturn';

describe('orcidReturn', () => {
  beforeEach(() => sessionStorage.clear());

  it('returns the remembered path once', () => {
    rememberOrcidReturn('/expert-workspace/profile/');
    expect(takeOrcidReturn()).toBe('/expert-workspace/profile/');
    expect(takeOrcidReturn()).toBeUndefined();
  });

  it.each([
    'https://evil.example/',
    '//evil.example/',
    '/\\evil.example/',
    '/\t/evil.example/',
    '/\n/evil.example/',
    '/\r/evil.example/',
    '\\/evil.example/',
    'javascript:alert(1)',
  ])('never returns to %s', (path) => {
    expect(isSafeReturnPath(path)).toBe(false);
    rememberOrcidReturn(path);
    expect(takeOrcidReturn()).toBeUndefined();
  });
});
