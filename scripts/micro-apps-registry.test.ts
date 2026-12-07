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
});
