import { describe, expect, it } from 'vitest';

import { getOfferingForOrderForm } from './orderFormOffering';

describe('getOfferingForOrderForm', () => {
  const options = {
    order: ['name', 'release_version'],
    options: {
      name: { type: 'string', label: 'Name' },
      release_version: { type: 'release', label: 'Release' },
    },
  };

  it('keeps the release option of an offering that publishes releases', () => {
    const offering = {
      options,
      plugin_options: { releases_enabled: true },
    } as any;
    expect(getOfferingForOrderForm(offering)).toBe(offering);
  });

  it('leaves the release option out while releases are off', () => {
    const offering = { options, plugin_options: {} } as any;
    const shown = getOfferingForOrderForm(offering);
    expect(shown.options.order).toEqual(['name']);
    expect(Object.keys(shown.options.options)).toEqual(['name']);
    // The same offering gives the same object.
    expect(getOfferingForOrderForm(offering)).toBe(shown);
  });

  it('returns an offering without a release option as it is', () => {
    const offering = {
      options: { order: ['name'], options: { name: options.options.name } },
      plugin_options: {},
    } as any;
    expect(getOfferingForOrderForm(offering)).toBe(offering);
  });
});
