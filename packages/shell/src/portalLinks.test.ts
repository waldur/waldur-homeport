import { describe, expect, it, vi } from 'vitest';

import { createPortalLinks } from './portalLinks';

vi.mock('./portalUrl', () => ({
  // Under the portal, as `dev:subpath` and production serve an app.
  portalUrl: (appName: string, path: string) => `/portal${path}`,
}));

describe('createPortalLinks', () => {
  const portal = createPortalLinks('my-infrastructure');

  it('links to a page, a resource and the sign-out', () => {
    expect(portal.page('/profile/keys/')).toBe('/portal/profile/keys/');
    expect(portal.resource('r1')).toBe('/portal/resource-details/r1/');
    expect(portal.logout()).toBe('/portal/logout/');
  });

  it('signs in and comes back to the page asked for', () => {
    expect(portal.login('http://localhost/vms/?tab=all')).toBe(
      `/portal/login/?next=${encodeURIComponent('http://localhost/vms/?tab=all')}`,
    );
  });

  it('comes back to this page by default', () => {
    expect(portal.login()).toBe(
      `/portal/login/?next=${encodeURIComponent(window.location.href)}`,
    );
  });
});
