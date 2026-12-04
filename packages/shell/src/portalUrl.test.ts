import { describe, expect, it } from 'vitest';

import { portalRoot, portalUrl } from './portalUrl';

describe('portalUrl', () => {
  it('is this origin’s root under the portal, whatever the env says', () => {
    expect(
      portalRoot('ai-inference', '/ai-inference/', 'http://localhost:8001/'),
    ).toBe('/');
    expect(
      portalUrl('ai-inference', '/logout/', '/portal/ai-inference/', undefined),
    ).toBe('/portal/logout/');
  });

  it('is VITE_ROOT_APP_URL on a standalone dev server', () => {
    expect(
      portalUrl('ai-inference', '/logout/', '/', 'http://localhost:8001/'),
    ).toBe('http://localhost:8001/logout/');
    expect(portalUrl('ai-inference', 'profile/keys/', '/', undefined)).toBe(
      '/profile/keys/',
    );
  });
});
