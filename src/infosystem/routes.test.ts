import { describe, expect, it } from 'vitest';

import { InfosystemFeatures } from '@/FeaturesEnums';
import { getTabs } from '@/navigation/useTabs';
import { states } from '@/states';

import { LEGACY_TAB_STATES } from './routes';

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
    expect(workspace.url).toBe('/infosystems/:infosystem_uuid/');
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
    ['infosystem.manage', 'manage/', 'Manage'],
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
      'infosystem.manage',
    ].map((name) => get(name).data.priority);
    expect([...priorities].sort((a, b) => a - b)).toEqual(priorities);
  });

  // The layout's tab bar: each tab is a child state, so the one open is the
  // current state and is the one highlighted.
  it('draws the workspace tabs from its child states', () => {
    const titles = getTabs(get('infosystem'), states).map((tab) => tab.title);
    expect(titles.slice(0, 5)).toEqual([
      'Dashboard',
      'Components',
      'Topology',
      'Resilience',
      'Plan',
    ]);
  });

  it.each([
    'organization-infosystem-create',
    'infosystems-create',
    'infosystem.plan-new',
  ])('opens the wizard %s as a full page, not a tab', (name) => {
    const state = get(name);
    expect(state.data.hideHeaderMenu).toBe(true);
    if (name !== 'infosystems-create') {
      expect(state.data.skipHero).toBe(true);
      expect(state.data.skipBreadcrumb).toBe(true);
    }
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
