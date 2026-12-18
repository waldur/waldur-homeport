import { describe, expect, it } from 'vitest';

import { collectMicroApps } from './micro-apps-registry.mjs';

describe('micro-apps registry', () => {
  it("carries each app's declared settings", () => {
    const { apps } = collectMicroApps();
    const inference = apps.find((app) => app.name === 'ai-inference');
    expect(inference.settings.map((setting) => setting.key)).toEqual([
      'offering_types',
      'offerings',
      'plugin_options',
    ]);
    expect(inference.settings[0]).toMatchObject({
      type: 'offering_type_list',
      default: ['Marketplace.SiteAgent'],
    });
    const callsApp = apps.find((app) => app.name === 'provider-calls');
    expect(callsApp.settings).toEqual([]);
  });

  it('carries the roles and the expert positions an app is offered by', () => {
    const { apps } = collectMicroApps();
    const experts = apps.find((app) => app.name === 'expert-workspace');
    expect(experts.visibleTo.positions).toEqual([
      'evaluator_role',
      'panel_chair',
      'expert_contract',
      'reviewer_pool',
    ]);
    expect(experts.visibleTo.roles).toEqual([
      'CALL.REVIEWER',
      'CALL.PANEL_MEMBER',
    ]);
    const callsApp = apps.find((app) => app.name === 'provider-calls');
    expect(callsApp.visibleTo.positions).toEqual([]);
  });

  it('keeps Resilience and DR behind the flags of its two modules', () => {
    const { apps } = collectMicroApps();
    const resilience = apps.find((app) => app.name === 'infosystem-resilience');
    expect(resilience.visibleTo.features).toEqual(['infosystem.enabled']);
    expect(resilience.visibleTo.anyFeatures).toEqual([
      'infosystem.resilience',
      'infosystem.disaster_recovery',
    ]);
    const costs = apps.find((app) => app.name === 'infosystem-costs');
    expect(costs.visibleTo.anyFeatures).toEqual([]);
  });
});
