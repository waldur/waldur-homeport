import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { LanguageUtilsService } from 'waldur-i18n-runtime';
import type { MicroAppSettingDeclaration } from 'waldur-shell';

import { renderWithProviders } from '@/test/harness';

import { MicroAppSettingsDialog, toConfig } from './MicroAppSettingsDialog';
import { MicroAppRow } from './utils';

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

describe('MicroAppSettingsDialog', () => {
  afterEach(() => {
    LanguageUtilsService.dictionary = {};
  });

  it("shows the app's setting labels and descriptions translated", async () => {
    const row: MicroAppRow = {
      name: 'my-infrastructure',
      title: 'My infrastructure',
      description: '',
      deployed: true,
      setting: { uuid: 's1', name: 'my-infrastructure', config: {} } as any,
      settings: [
        {
          key: 'show_kubernetes',
          type: 'boolean',
          label: 'Show Kubernetes',
          description: "List the projects' Kubernetes clusters.",
          default: true,
        },
      ],
    };
    LanguageUtilsService.dictionary = {
      'Show Kubernetes': 'Näita Kubernetest',
      "List the projects' Kubernetes clusters.":
        'Projektide Kubernetese klastrid.',
    };
    renderWithProviders(<MicroAppSettingsDialog resolve={{ row }} />);

    expect(await screen.findByText('Näita Kubernetest')).toBeInTheDocument();
    expect(
      screen.getByText('Projektide Kubernetese klastrid.'),
    ).toBeInTheDocument();
  });

  it('warns that the values are visible to the app users', async () => {
    const row: MicroAppRow = {
      name: 'ai-inference',
      title: 'AI inference',
      description: '',
      deployed: true,
      setting: { uuid: 's2', name: 'ai-inference', config: {} } as any,
      settings: [],
    };
    renderWithProviders(<MicroAppSettingsDialog resolve={{ row }} />);

    expect(
      await screen.findByText(/can read these values, so do not enter secrets/),
    ).toBeInTheDocument();
  });
});
