import { describe, expect, it } from 'vitest';

import { InfosystemFeatures } from '@/FeaturesEnums';
import { states } from '@/states';

describe('infosystem routes', () => {
  const byName = new Map(states.map((state) => [state.name, state]));

  it.each(['organization-infosystems', 'organization-infosystem-details'])(
    'registers %s under the organization behind the feature flag',
    (name) => {
      const state = byName.get(name);
      expect(state).toBeDefined();
      expect(state.parent).toBe('organization');
      expect(state.data.feature).toBe(InfosystemFeatures.enabled);
    },
  );

  it('lists the infosystems page in the organization menu', () => {
    const state = byName.get('organization-infosystems');
    expect(state.data.skipBreadcrumb).toBeFalsy();
    expect(state.data.breadcrumb()).toBe('Infosystems');
  });

  it('keeps the details page out of the menu and its tab in the URL', () => {
    const state = byName.get('organization-infosystem-details');
    expect(state.data.skipBreadcrumb).toBe(true);
    expect(state.url).toBe('infosystems/:infosystem_uuid/?tab');
    expect(state.params.tab).toEqual({ dynamic: true });
  });
});
