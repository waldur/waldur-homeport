import { describe, expect, it } from 'vitest';

import type { MicroAppSettingDeclaration } from 'waldur-shell';

import { toConfig } from './MicroAppSettingsDialog';

const DECLARED: MicroAppSettingDeclaration[] = [
  {
    key: 'offering_types',
    type: 'offering_type_list',
    label: 'Offering types',
    default: ['Marketplace.SiteAgent'],
  },
  { key: 'offerings', type: 'offering_list', label: 'Offerings', default: [] },
  {
    key: 'show_kubernetes',
    type: 'boolean',
    label: 'Kubernetes',
    default: true,
  },
];

describe('toConfig', () => {
  it('keeps only what differs from the defaults, offerings by uuid', () => {
    expect(
      toConfig(DECLARED, {
        offering_types: ['Marketplace.SiteAgent'],
        offerings: [{ uuid: 'o1', name: 'Gateway' }],
        show_kubernetes: false,
      }),
    ).toEqual({ offerings: ['o1'], show_kubernetes: false });
  });

  it('saves nothing when every setting is at its default', () => {
    expect(
      toConfig(DECLARED, {
        offering_types: ['Marketplace.SiteAgent'],
        offerings: [],
        show_kubernetes: true,
      }),
    ).toEqual({});
  });
});
