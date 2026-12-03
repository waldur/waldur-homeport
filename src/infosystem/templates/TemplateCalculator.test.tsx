import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  customersRetrieve,
  infosystemTemplatesList,
  infosystemTemplatesQuote,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { parseSizing } from './admin/TemplateFormDialog';
import { TemplateCalculator } from './TemplateCalculator';
import { formatSizing } from './utils';

const TEMPLATE = {
  uuid: 'tpl-1',
  name: 'Three-tier web application',
  components: [],
  dependencies: [],
  category_components: {
    'cat-vm': [
      { type: 'vcpu', name: 'vCPU', measured_unit: 'cores' },
      { type: 'ram', name: 'RAM', measured_unit: 'GB' },
    ],
  },
};

const candidate = (
  uuid: string,
  name: string,
  monthly: string,
  fits = true,
) => ({
  offering_uuid: uuid,
  offering_name: name,
  provider_name: 'Cloud provider',
  plan_uuid: fits ? `${uuid}-plan` : null,
  plan_name: fits ? 'Standard' : null,
  limits: {},
  unit_monthly: monthly,
  monthly,
  fits,
  problem: fits ? '' : 'Has no component for vcpu.',
  usage_components: [],
});

const quote = (chosen: string, monthly: string) => ({
  tier: 'medium',
  kind: 'production',
  monthly,
  yearly: String(Number(monthly) * 12),
  complete: true,
  components: [
    {
      uuid: 'tc-app',
      name: 'application',
      role: 'application',
      category_uuid: 'cat-vm',
      category_title: 'Virtual machines',
      sizing: { vcpu: 4, ram: 8 },
      count: 3,
      candidates: [
        candidate('off-a', 'Tallinn VPC', '120.00'),
        candidate('off-b', 'Tartu VPC', '150.00'),
        candidate('off-c', 'Legacy VM', null, false),
      ],
      chosen_offering_uuid: chosen,
      monthly,
      cheapest_monthly: '120.00',
    },
  ],
});

describe('sizing', () => {
  it('reads and shows type=amount pairs', () => {
    expect(parseSizing('vcpu=4, ram=8 bad storage=0')).toEqual({
      vcpu: 4,
      ram: 8,
    });
    expect(
      formatSizing({ vcpu: 4, ram: 8 }, TEMPLATE.category_components['cat-vm']),
    ).toBe('4 vCPU · 8 GB RAM');
    expect(formatSizing({ storage: 50 })).toBe('50 storage');
  });
});

describe('TemplateCalculator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'infosystems-calculator' },
      params: { customer: 'org-1' },
    } as any);
    vi.mocked(infosystemTemplatesList).mockResolvedValue({
      data: [TEMPLATE],
    } as any);
    vi.mocked(customersRetrieve).mockResolvedValue({
      data: { uuid: 'org-1', name: 'Tax Board' },
    } as any);
    vi.mocked(infosystemTemplatesQuote).mockImplementation(
      ({ body }) =>
        Promise.resolve({
          data:
            body.choices?.['tc-app'] === 'off-b'
              ? quote('off-b', '150.00')
              : quote('off-a', '120.00'),
        }) as any,
    );
  });

  it('prices the template and re-prices on another offering', async () => {
    renderWithProviders(<TemplateCalculator />);
    const select = await screen.findByRole('combobox', {
      name: 'Offering for application',
    });
    expect(screen.getByText('4 vCPU · 8 GB RAM')).toBeInTheDocument();
    // The offering that cannot cover the sizing is listed, but not chosen.
    expect(
      screen.getByRole('option', { name: /Legacy VM.*Has no component/ }),
    ).toBeDisabled();
    expect(infosystemTemplatesQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { uuid: 'tpl-1' },
        body: expect.objectContaining({ customer: 'org-1', choices: {} }),
      }),
    );

    await userEvent.selectOptions(select, 'off-b');
    await waitFor(() =>
      expect(infosystemTemplatesQuote).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ choices: { 'tc-app': 'off-b' } }),
        }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Offering for application' }),
      ).toHaveValue('off-b'),
    );
  });
});
