import { describe, expect, it } from 'vitest';

import {
  fitsSetting,
  MicroAppSettingDeclaration,
  resolveMicroAppConfig,
} from './microAppConfig';

const DECLARED: MicroAppSettingDeclaration[] = [
  {
    key: 'offering_types',
    type: 'offering_type_list',
    label: 'Offering types',
    default: ['Marketplace.SiteAgent'],
  },
  { key: 'offerings', type: 'offering_list', label: 'Offerings' },
  {
    key: 'show_kubernetes',
    type: 'boolean',
    label: 'Kubernetes',
    default: true,
  },
  { key: 'limit', type: 'number', label: 'Limit' },
];

describe('resolveMicroAppConfig', () => {
  it('takes the defaults without the operator values', () => {
    expect(resolveMicroAppConfig(DECLARED)).toEqual({
      offering_types: ['Marketplace.SiteAgent'],
      offerings: [],
      show_kubernetes: true,
      limit: 0,
    });
  });

  it("takes the operator's values, and a default for one of the wrong type", () => {
    expect(
      resolveMicroAppConfig(DECLARED, {
        offerings: ['o1'],
        show_kubernetes: 'no',
        limit: 3,
        unknown: true,
      }),
    ).toEqual({
      offering_types: ['Marketplace.SiteAgent'],
      offerings: ['o1'],
      show_kubernetes: true,
      limit: 3,
    });
  });
});

describe('fitsSetting', () => {
  it('checks lists, numbers, booleans and text', () => {
    expect(fitsSetting('string_list', ['a'])).toBe(true);
    expect(fitsSetting('offering_list', [1])).toBe(false);
    expect(fitsSetting('number', Number.NaN)).toBe(false);
    expect(fitsSetting('boolean', false)).toBe(true);
    expect(fitsSetting('string', 1)).toBe(false);
  });
});
