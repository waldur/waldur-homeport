import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatSizing } from 'waldur-infosystem';
import {
  customersRetrieve,
  infosystemTemplatesList,
  infosystemTemplatesQuote,
} from 'waldur-js-client';

import { renderWithProviders } from '../test/render';

import {
  chosenOfferings,
  costPlanRows,
  excludedKey,
  fileSlug,
  phaseCell,
  phaseMonthly,
} from './costPlan';
import { TemplateCalculator } from './TemplateCalculator';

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

// Opened from the portal with the organization chosen, unless a test
// opens it without one.
const route = vi.hoisted(() => ({ search: 'customer=org-1' }));
vi.mock('../router', () => ({
  useRoute: () => ({
    page: 'calculator',
    params: new URLSearchParams(route.search),
  }),
}));

describe('sizing', () => {
  it('shows type=amount pairs', () => {
    expect(
      formatSizing({ vcpu: 4, ram: 8 }, TEMPLATE.category_components['cat-vm']),
    ).toBe('4 vCPU · 8 GB RAM');
    expect(formatSizing({ storage: 50 })).toBe('50 storage');
  });
});

describe('TemplateCalculator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.search = 'customer=org-1';
    vi.mocked(infosystemTemplatesList).mockResolvedValue({
      data: [TEMPLATE],
    } as any);
    vi.mocked(customersRetrieve).mockResolvedValue({
      data: { uuid: 'org-1', name: 'Tax Board' },
    } as any);
    vi.mocked(infosystemTemplatesQuote).mockImplementation(({ body }) => {
      // Test and staging run one of each at half the size: a quarter of the
      // price here, and the dearer offering does not fit in test.
      const share = body.kind === 'production' ? 1 : 0.25;
      const base =
        body.choices?.['tc-app'] === 'off-b'
          ? quote('off-b', '150.00')
          : quote('off-a', '120.00');
      base.components[0].candidates = base.components[0].candidates.map(
        (item) =>
          !item.fits
            ? item
            : body.kind === 'test' && item.offering_uuid === 'off-b'
              ? {
                  ...item,
                  fits: false,
                  monthly: null,
                  problem: 'No plan covers the sizing.',
                }
              : { ...item, monthly: (Number(item.monthly) * share).toFixed(2) },
      );
      return Promise.resolve({ data: base }) as any;
    });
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
    for (const kind of ['test', 'staging', 'production']) {
      expect(infosystemTemplatesQuote).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'tpl-1' },
          body: expect.objectContaining({
            customer: 'org-1',
            kind,
            choices: {},
          }),
        }),
      );
    }
    // Each phase prices the chosen offering at its own size: test and
    // staging at a quarter, production in full: a stat card and a table
    // cell each for test and staging.
    expect(screen.getAllByText('€30.00 / month')).toHaveLength(4);
    expect(screen.getAllByText('€120.00 / month').length).toBeGreaterThan(0);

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
    // The dearer offering does not cover test.
    expect(
      await screen.findByText('Not available: No plan covers the sizing.'),
    ).toBeInTheDocument();
  });
});

describe('TemplateCalculator without an organization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.search = '';
    vi.mocked(infosystemTemplatesList).mockResolvedValue({
      data: [TEMPLATE],
    } as any);
    vi.mocked(infosystemTemplatesQuote).mockResolvedValue({
      data: quote('off-a', '120.00'),
    } as any);
  });

  it('prices at list prices, and creating needs an organization', async () => {
    renderWithProviders(<TemplateCalculator />);
    await screen.findByRole('combobox', { name: 'Offering for application' });
    expect(infosystemTemplatesQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ customer: null, project: null }),
      }),
    );
    expect(customersRetrieve).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Create infosystem' }),
    ).toBeDisabled();
  });
});

describe('cost plan', () => {
  const production = quote('off-a', '120.00') as any;
  const half = {
    ...production,
    components: [
      {
        ...production.components[0],
        candidates: production.components[0].candidates.map((item) =>
          item.fits ? { ...item, monthly: '30.00' } : item,
        ),
      },
    ],
  };

  it("prices each phase on production's choice and leaves out unticked rows", () => {
    const chosen = chosenOfferings(production);
    expect(chosen).toEqual({ 'tc-app': 'off-a' });
    expect(phaseMonthly('test', half, chosen, {})).toBe(30);
    expect(
      phaseMonthly('test', half, chosen, {
        [excludedKey('test', 'tc-app')]: true,
      }),
    ).toBe(0);
    expect(phaseCell(half.components[0], 'off-c')).toEqual(
      expect.objectContaining({
        monthly: null,
        problem: 'Has no component for vcpu.',
      }),
    );
  });

  it('exports the functions and the totals', () => {
    const rows = costPlanRows({
      production,
      quotes: { test: half, staging: half, production },
      excluded: {},
      sizingText: () => '4 vCPU',
      phaseLabel: (phase) => phase,
      labels: {
        function: 'Function',
        sizing: 'Sizing',
        offering: 'Offering',
        provider: 'Provider',
        plan: 'Plan',
        included: 'included',
        monthly: 'per month',
        notAvailable: 'n/a',
        phaseTotal: 'per month',
        productionYearly: 'Production yearly',
      },
    });
    expect(rows[1]).toEqual([
      'application',
      '4 vCPU',
      'Tallinn VPC',
      'Cloud provider',
      'Standard',
      '1',
      '30.00',
      '1',
      '30.00',
      '1',
      '120.00',
    ]);
    expect(rows).toContainEqual(['test: per month', '30.00']);
    expect(rows).toContainEqual(['Production yearly', '1440.00']);
    expect(rows.flat()).not.toContain('Total to go-live');
    expect(fileSlug('Three-tier web application')).toBe(
      'three-tier-web-application',
    );
  });
});
