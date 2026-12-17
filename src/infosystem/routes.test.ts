import { afterEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { getTabs } from '@/navigation/useTabs';
import { states } from '@/states';

import { LEGACY_TAB_STATES } from './routes';

// Whether the user may open each infosystem micro-app (appAccess.test.ts
// covers the rule itself).
const apps = vi.hoisted(() => ({ costs: true, resilience: true }));
vi.mock('./appAccess', () => ({
  isCostsAppOffered: () => apps.costs,
  isResilienceAppOffered: () => apps.resilience,
}));

const byName = new Map(states.map((state) => [state.name, state]));
const get = (name: string) => {
  const state = byName.get(name);
  expect(state, name).toBeDefined();
  return state;
};

describe('infosystem routes', () => {
  it('lists every visible infosystem at the top level', () => {
    const state = get('infosystems');
    expect(state.url).toBe('/infosystems/');
    expect(state.parent).toBe('layout');
    expect(state.data.feature).toBe(InfosystemFeatures.enabled);
  });

  it('gives each infosystem a workspace of its own', () => {
    const workspace = get('infosystem');
    expect(workspace.abstract).toBe(true);
    expect(workspace.url).toBe('/infosystem-environments/:infosystem_uuid/');
    expect(workspace.parent).toBe('layout');
    expect(workspace.data.feature).toBe(InfosystemFeatures.enabled);
    // The layout draws the tabs of the state that has a title.
    expect(workspace.data.title()).toBe('Infosystem');
  });

  it.each([
    ['infosystem.dashboard', '', 'Dashboard'],
    ['infosystem.components', 'components/', 'Components'],
    ['infosystem.topology', 'topology/', 'Topology'],
    ['infosystem.resilience', 'resilience/', 'Resilience'],
    ['infosystem.plan', 'plan/', 'Plan'],
    ['infosystem.events', 'audit-log/', 'Audit log'],
  ])('has the tab %s at its own URL', (name, url, title) => {
    const state = get(name);
    expect(state.url).toBe(url);
    expect(state.data.breadcrumb()).toBe(title);
    expect(state.data.skipBreadcrumb).toBeFalsy();
  });

  it('orders the tabs as the workspace reads them', () => {
    const priorities = [
      'infosystem.dashboard',
      'infosystem.components',
      'infosystem.topology',
      'infosystem.resilience',
      'infosystem.plan',
      'infosystem.dr',
      'infosystem.events',
    ].map((name) => get(name).data.priority);
    expect([...priorities].sort((a, b) => a - b)).toEqual(priorities);
  });

  // The layout's tab bar: each tab is a child state, so the one open is the
  // current state and is the one highlighted.
  describe('workspace tabs', () => {
    const features = ENV.FEATURES;
    const setFeatures = (infosystem: object, marketplace: object = {}) => {
      ENV.FEATURES = { infosystem, marketplace } as any;
    };
    const titles = () =>
      getTabs(get('infosystem'), states).map((tab) => tab.title);
    afterEach(() => {
      ENV.FEATURES = features;
      apps.costs = true;
      apps.resilience = true;
    });

    it('draws the workspace tabs from its child states', () => {
      setFeatures({
        enabled: true,
        resilience: true,
        cost_estimation: true,
      });
      expect(titles()).toEqual([
        'Dashboard',
        'Components',
        'Topology',
        'Resilience',
        'Plan',
        'Audit log',
      ]);
    });

    it('leaves out the tabs of disabled modules', () => {
      setFeatures({ enabled: true });
      // The audit log is no module: everyone who sees it has it.
      expect(titles()).toEqual([
        'Dashboard',
        'Components',
        'Topology',
        'Audit log',
      ]);
    });

    it('leaves out the tabs of a micro-app that is off for the user', () => {
      setFeatures({
        enabled: true,
        resilience: true,
        cost_estimation: true,
        disaster_recovery: true,
      });
      apps.costs = false;
      expect(titles()).not.toContain('Plan');
      expect(titles()).toContain('Resilience');
      apps.resilience = false;
      expect(titles()).toEqual([
        'Dashboard',
        'Components',
        'Topology',
        'Audit log',
      ]);
    });

    it('leaves out Plan while prices are concealed', () => {
      setFeatures(
        { enabled: true, resilience: true, cost_estimation: true },
        { conceal_prices: true },
      );
      expect(titles()).not.toContain('Plan');
    });
  });

  it('lists the linked infosystems on a project tab', () => {
    const state = get('project.infosystems');
    expect(state.url).toBe('infosystems/');
    expect(state.data.feature).toBe(InfosystemFeatures.enabled);
  });

  it('gates each module tab by its own feature', () => {
    expect(get('infosystem.resilience').data.feature).toBe(
      InfosystemFeatures.resilience,
    );
    expect(get('infosystem.plan').data.feature).toBe(
      InfosystemFeatures.cost_estimation,
    );
    expect(get('infosystem.plan-new').data.feature).toBe(
      InfosystemFeatures.cost_estimation,
    );
  });

  // Edit is reached from the View / Edit switch above the header, as on a
  // project page, and keeps the URL the Manage tab had.
  it('keeps Edit at the old manage URL, out of the page tabs', () => {
    const state = get('infosystem.manage');
    expect(state.url).toBe('manage/?tab&team_tab');
    expect(state.params.tab).toEqual({ dynamic: true });
    expect(state.params.team_tab).toEqual({ dynamic: true });
    expect(state.data.breadcrumb()).toBe('Edit');
    expect(state.data.skipBreadcrumb).toBe(true);
    expect(state.data.hideHeaderMenu).toBe(true);
    expect(state.data.skipHero).toBeFalsy();
    expect(state.data.permissions).toHaveLength(1);
  });

  it('opens the plan wizard as a full page, not a tab', () => {
    const state = get('infosystem.plan-new');
    expect(state.data.hideHeaderMenu).toBe(true);
    expect(state.data.skipHero).toBe(true);
    expect(state.data.skipBreadcrumb).toBe(true);
  });

  it('sends the old discover page to the Components tab, where it is a dialog', () => {
    const redirect = get('infosystem.discover').redirectTo as (
      transition: unknown,
    ) => unknown;
    expect(
      redirect({ params: () => ({ infosystem_uuid: 'is-1' }) } as unknown),
    ).toEqual({
      state: 'infosystem.components',
      params: { infosystem_uuid: 'is-1' },
    });
  });

  it('sends the old create pages to the lists, where Add opens a dialog', () => {
    expect(get('infosystems-create').redirectTo).toBe('infosystems');
    const redirect = get('organization-infosystem-create').redirectTo as (
      transition: unknown,
    ) => unknown;
    expect(redirect({ params: () => ({ uuid: 'org-1' }) } as unknown)).toEqual({
      state: 'organization-infosystems',
      params: { uuid: 'org-1' },
    });
  });

  it('keeps the organization tab in the organization menu', () => {
    const state = get('organization-infosystems');
    expect(state.parent).toBe('organization');
    expect(state.data.feature).toBe(InfosystemFeatures.enabled);
    expect(state.data.skipBreadcrumb).toBeFalsy();
  });

  describe('old details links', () => {
    const redirect = (tab?: string) =>
      (get('organization-infosystem-details').redirectTo as any)({
        params: () => ({ uuid: 'org', infosystem_uuid: 'is-1', tab }),
      });

    it.each([
      ['components', 'infosystem.components'],
      ['bindings', 'infosystem.components'],
      ['analysis', 'infosystem.resilience'],
      ['estimate', 'infosystem.plan'],
      [undefined, 'infosystem.dashboard'],
    ])('send ?tab=%s to %s', (tab, target) => {
      expect(redirect(tab)).toEqual({
        state: target,
        params: { infosystem_uuid: 'is-1' },
      });
    });

    it('stay out of the menu', () => {
      expect(get('organization-infosystem-details').data.skipBreadcrumb).toBe(
        true,
      );
    });

    it('map only to states that exist', () => {
      Object.values(LEGACY_TAB_STATES).forEach((name) => get(name));
    });
  });
});
