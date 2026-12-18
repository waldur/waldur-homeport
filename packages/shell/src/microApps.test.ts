import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchMicroApps,
  hasMicroAppFeatures,
  isMicroAppOffered,
  isMicroAppVisible,
  mergeFeatureFlags,
  MicroAppEntry,
  portalBase,
  resetMicroAppsRegistry,
  useMicroAppEntry,
} from './microApps';

const app = (visibleTo: Partial<MicroAppEntry['visibleTo']> = {}) => ({
  name: 'provider-calls',
  title: 'Calls for providers',
  description: '',
  visibleTo: { features: [], roles: [], staffOnly: false, ...visibleTo },
});

const ON = { user: { show_micro_apps: true } };
const viewer = (roleNames: string[] = [], isStaff = false) => ({
  isStaff,
  roleNames,
});

describe('isMicroAppVisible', () => {
  it('lists nothing while the micro-apps feature is off', () => {
    expect(isMicroAppVisible(app(), viewer([], true), {})).toBe(false);
    expect(
      isMicroAppVisible(app(), viewer([], true), {
        user: { show_micro_apps: false },
      }),
    ).toBe(false);
  });

  it('shows an app without rules to every signed-in user', () => {
    expect(isMicroAppVisible(app(), viewer(), ON)).toBe(true);
  });

  it('needs every feature the app names', () => {
    const needs = app({
      features: ['marketplace.show_call_management_functionality'],
    });
    expect(isMicroAppVisible(needs, viewer(), ON)).toBe(false);
    expect(
      isMicroAppVisible(needs, viewer(), {
        ...ON,
        marketplace: { show_call_management_functionality: true },
      }),
    ).toBe(true);
  });

  it('needs one of the roles the app names; staff and support pass', () => {
    const forManagers = app({ roles: ['OFFERING.MANAGER'] });
    expect(isMicroAppVisible(forManagers, viewer(['CUSTOMER.OWNER']), ON)).toBe(
      false,
    );
    expect(
      isMicroAppVisible(forManagers, viewer(['OFFERING.MANAGER']), ON),
    ).toBe(true);
    expect(isMicroAppVisible(forManagers, viewer([], true), ON)).toBe(true);
    expect(
      isMicroAppVisible(
        forManagers,
        { isStaff: false, isSupport: true, roleNames: [] },
        ON,
      ),
    ).toBe(true);
  });

  it('offers an app by a role or by an expert position', () => {
    const forExperts = app({
      roles: ['CALL.REVIEWER'],
      positions: ['evaluator_role', 'panel_chair'],
    });
    const expert = (positions: string[], roleNames: string[] = []) => ({
      isStaff: false,
      roleNames,
      positions,
    });
    expect(isMicroAppVisible(forExperts, expert(['panel_chair']), ON)).toBe(
      true,
    );
    expect(isMicroAppVisible(forExperts, expert(['evaluator_role']), ON)).toBe(
      true,
    );
    expect(
      isMicroAppVisible(forExperts, expert([], ['CALL.REVIEWER']), ON),
    ).toBe(true);
    expect(isMicroAppVisible(forExperts, expert(['reviewer_pool']), ON)).toBe(
      false,
    );
    expect(isMicroAppVisible(forExperts, expert([]), ON)).toBe(false);
    // A viewer from before positions existed holds none.
    expect(isMicroAppVisible(forExperts, viewer(), ON)).toBe(false);
  });

  it('needs a position when the app names positions and no roles', () => {
    const chairsOnly = app({ positions: ['panel_chair'] });
    expect(isMicroAppVisible(chairsOnly, viewer(), ON)).toBe(false);
    expect(
      isMicroAppVisible(
        chairsOnly,
        { isStaff: false, roleNames: [], positions: ['panel_chair'] },
        ON,
      ),
    ).toBe(true);
    expect(isMicroAppVisible(chairsOnly, viewer([], true), ON)).toBe(true);
  });

  it('keeps a staff-only app from everyone else, whatever their roles', () => {
    const staffOnly = app({ staffOnly: true, roles: ['OFFERING.MANAGER'] });
    expect(isMicroAppVisible(staffOnly, viewer(['OFFERING.MANAGER']), ON)).toBe(
      false,
    );
    expect(isMicroAppVisible(staffOnly, viewer([], true), ON)).toBe(true);
  });
});

describe('isMicroAppVisible with an operator setting', () => {
  const withSetting = (setting: boolean, roleNames: string[] = []) => ({
    ...viewer(roleNames),
    microApps: { 'provider-calls': setting },
  });

  it('lists an app set on even while the micro-apps feature is off', () => {
    expect(isMicroAppVisible(app(), withSetting(true), {})).toBe(true);
  });

  it('hides an app set off even while the micro-apps feature is on', () => {
    expect(isMicroAppVisible(app(), withSetting(false), ON)).toBe(false);
  });

  it('keeps the app’s own prerequisites', () => {
    const forManagers = app({ roles: ['OFFERING.MANAGER'] });
    expect(isMicroAppVisible(forManagers, withSetting(true), {})).toBe(false);
    expect(
      isMicroAppVisible(
        forManagers,
        withSetting(true, ['OFFERING.MANAGER']),
        {},
      ),
    ).toBe(true);
  });

  it('follows the feature for an app without a setting', () => {
    const other = { ...viewer(), microApps: { 'other-app': true } };
    expect(isMicroAppVisible(app(), other, {})).toBe(false);
    expect(isMicroAppVisible(app(), other, ON)).toBe(true);
  });
});

describe('isMicroAppOffered', () => {
  const user = (microApps?: Record<string, boolean>) => ({
    isStaff: false,
    isSupport: false,
    microApps,
  });

  it('follows the operator’s setting when the app has one', () => {
    expect(isMicroAppOffered('a', user({ a: false }), ON)).toBe(false);
    expect(isMicroAppOffered('a', user({ a: true }), {})).toBe(true);
    expect(
      isMicroAppOffered('a', { ...user({ a: false }), isStaff: true }, ON),
    ).toBe(false);
  });

  it('follows the feature for an app without a setting', () => {
    expect(isMicroAppOffered('a', user({}), {})).toBe(false);
    expect(isMicroAppOffered('a', user(undefined), {})).toBe(false);
    expect(isMicroAppOffered('a', user({}), ON)).toBe(true);
  });

  it('lets staff and support try out an app without a setting', () => {
    expect(isMicroAppOffered('a', { ...user({}), isStaff: true }, {})).toBe(
      true,
    );
    expect(isMicroAppOffered('a', { ...user({}), isSupport: true }, {})).toBe(
      true,
    );
  });

  it('does not gate the portal itself', () => {
    expect(isMicroAppOffered(undefined, user({}), {})).toBe(true);
  });
});

describe('mergeFeatureFlags', () => {
  it('lays the user’s values over the public ones, section by section', () => {
    expect(
      mergeFeatureFlags(
        { user: { ssh_keys: true, show_slug: false }, deployment: { x: true } },
        { user: { show_slug: true } },
      ),
    ).toEqual({
      user: { ssh_keys: true, show_slug: true },
      deployment: { x: true },
    });
  });

  it('leaves the public flags untouched', () => {
    const base = { user: { show_slug: false } };
    mergeFeatureFlags(base, { user: { show_slug: true } });
    expect(base.user.show_slug).toBe(false);
  });
});

describe('portalBase', () => {
  it('is the root app’s own base', () => {
    expect(portalBase('/')).toBe('/');
    expect(portalBase('/21684/')).toBe('/21684/');
  });

  it('is the path above a micro-app, under a relocated deployment too', () => {
    expect(portalBase('/provider-calls/', 'provider-calls')).toBe('/');
    expect(portalBase('/21684/provider-calls/', 'provider-calls')).toBe(
      '/21684/',
    );
  });

  it('stays put on a micro-app’s standalone dev server', () => {
    expect(portalBase('/', 'provider-calls')).toBe('/');
  });
});

describe('fetchMicroApps', () => {
  const respond = (body: string, contentType: string, ok = true) =>
    vi.fn().mockResolvedValue(
      new Response(body, {
        status: ok ? 200 : 404,
        headers: { 'content-type': contentType },
      }),
    );

  beforeEach(() => resetMicroAppsRegistry());
  afterEach(() => vi.unstubAllGlobals());

  it('reads the registry next to the portal', async () => {
    const fetchMock = respond(
      JSON.stringify({ apps: [app()] }),
      'application/json',
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchMicroApps('/21684/')).resolves.toEqual([app()]);
    expect(fetchMock).toHaveBeenCalledWith(
      '/21684/micro-apps.json',
      expect.anything(),
    );
  });

  it('lists nothing when the SPA fallback answers with index.html', async () => {
    vi.stubGlobal('fetch', respond('<!doctype html>', 'text/html'));
    await expect(fetchMicroApps('/')).resolves.toEqual([]);
  });

  it('lists nothing when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));
    await expect(fetchMicroApps('/')).resolves.toEqual([]);
  });

  it('asks again after a failure, not after a success', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('down'))
      .mockResolvedValue(
        new Response(JSON.stringify({ apps: [app()] }), {
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchMicroApps('/')).resolves.toEqual([]);
    await expect(fetchMicroApps('/')).resolves.toEqual([app()]);
    await fetchMicroApps('/');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('asks once per page', async () => {
    const fetchMock = respond(JSON.stringify({ apps: [] }), 'application/json');
    vi.stubGlobal('fetch', fetchMock);
    await fetchMicroApps('/');
    await fetchMicroApps('/');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('hasMicroAppFeatures', () => {
  const needs = app({ features: ['infosystem.enabled'] });

  it('holds while every feature the app names is on', () => {
    expect(hasMicroAppFeatures(needs, { infosystem: { enabled: true } })).toBe(
      true,
    );
    expect(hasMicroAppFeatures(app(), {})).toBe(true);
  });

  it('fails while one is off, whoever opens the app', () => {
    expect(hasMicroAppFeatures(needs, { infosystem: { enabled: false } })).toBe(
      false,
    );
    expect(hasMicroAppFeatures(needs, {})).toBe(false);
  });

  it('needs one of the module flags an app of modules names', () => {
    const modules = app({
      features: ['infosystem.enabled'],
      anyFeatures: ['infosystem.resilience', 'infosystem.disaster_recovery'],
    });
    expect(
      hasMicroAppFeatures(modules, {
        infosystem: { enabled: true, disaster_recovery: true },
      }),
    ).toBe(true);
    expect(
      hasMicroAppFeatures(modules, {
        infosystem: { enabled: true, resilience: false },
      }),
    ).toBe(false);
    // The modules alone do not do: the flags in `features` still all count.
    expect(
      hasMicroAppFeatures(modules, {
        infosystem: { enabled: false, resilience: true },
      }),
    ).toBe(false);
  });

  it('lists the app for a user only with one of its module flags on', () => {
    const modules = app({ anyFeatures: ['infosystem.resilience'] });
    expect(isMicroAppVisible(modules, viewer(), ON)).toBe(false);
    expect(
      isMicroAppVisible(modules, viewer(), {
        ...ON,
        infosystem: { resilience: true },
      }),
    ).toBe(true);
  });
});

describe('useMicroAppEntry', () => {
  beforeEach(() => resetMicroAppsRegistry());
  afterEach(() => vi.unstubAllGlobals());

  it('waits for the registry, then gives the app its entry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ apps: [app()] }), {
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    const { result } = renderHook(() =>
      useMicroAppEntry('/', 'provider-calls'),
    );
    expect(result.current.loaded).toBe(false);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.entry?.name).toBe('provider-calls');
  });

  it('settles without an entry when there is no registry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));
    const { result } = renderHook(() =>
      useMicroAppEntry('/', 'provider-calls'),
    );
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.entry).toBeUndefined();
  });

  it('needs nothing in the portal itself', () => {
    const { result } = renderHook(() => useMicroAppEntry('/', undefined));
    expect(result.current).toEqual({ loaded: true });
  });
});
