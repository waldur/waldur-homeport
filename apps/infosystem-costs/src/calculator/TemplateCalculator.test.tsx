import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatSizing } from 'waldur-infosystem';
import {
  customersRetrieve,
  infosystemTemplatesDraftQuote,
  infosystemTemplatesList,
  infosystemTemplatesPlatformsList,
  infosystemTemplatesQuote,
  infosystemTemplatesServiceOfferingsList,
  infosystemTemplatesServiceQuote,
  marketplaceCategoriesList,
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

const mockCategories = () =>
  vi.mocked(marketplaceCategoriesList).mockResolvedValue({
    data: [
      {
        uuid: 'cat-vm',
        title: 'Virtual machines',
        default_vm_category: true,
        components: TEMPLATE.category_components['cat-vm'],
      },
    ],
  } as any);

const modal = vi.hoisted(() => ({ openDialog: vi.fn() }));
vi.mock('waldur-ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-ui')>()),
  useModal: () => modal,
}));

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
    mockCategories();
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
    // Each environment has the sizing it prices behind its price's hint.
    // The first is the function's: its role and category.
    const hints = screen.getAllByRole('button', { name: 'Details' });
    expect(hints).toHaveLength(4);
    await userEvent.hover(hints[0]);
    expect(
      await screen.findByText('Application · Virtual machines'),
    ).toBeInTheDocument();
    await userEvent.hover(hints[1]);
    expect(
      await screen.findByText('3 × 4 vCPU · 8 GB RAM'),
    ).toBeInTheDocument();
    // The offering that cannot cover the sizing is listed, but not chosen.
    expect(
      screen.getByRole('option', { name: /Legacy VM.*Has no component/ }),
    ).toBeDisabled();
    for (const [kind, scale, one] of [
      ['test', '0.50', true],
      ['staging', '0.50', false],
      ['production', '1.00', false],
    ]) {
      expect(infosystemTemplatesQuote).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { uuid: 'tpl-1' },
          body: expect.objectContaining({
            customer: 'org-1',
            kind,
            choices: {},
            scale,
            one_of_each: one,
          }),
        }),
      );
    }
    // Each environment prices the chosen offering at its own size: test
    // and staging at a quarter, production in full: a stat card and a
    // table cell each for test and staging.
    expect(screen.getAllByText('€30.00')).toHaveLength(4);
    expect(screen.getAllByText('€120.00').length).toBeGreaterThan(0);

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
    const missing = await screen.findByRole('cell', { name: /Not available/ });
    await userEvent.hover(
      within(missing).getByRole('button', { name: 'Details' }),
    );
    expect(
      await screen.findByText('No plan covers the sizing.'),
    ).toBeInTheDocument();
  });

  it('prices an environment at the size and count set for it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await screen.findByRole('combobox', { name: 'Offering for application' });
    const size = screen.getByLabelText('Size of Test');
    await user.clear(size);
    await user.type(size, '100');
    await user.selectOptions(screen.getByLabelText('Functions of Test'), 'all');
    await waitFor(() =>
      expect(infosystemTemplatesQuote).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            kind: 'test',
            scale: '1.00',
            one_of_each: false,
          }),
        }),
      ),
    );
  });

  it('adds an environment of its own', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await screen.findByRole('combobox', { name: 'Offering for application' });
    await user.click(screen.getByRole('button', { name: 'Add environment' }));
    expect(screen.getAllByTestId('calculator-environment')).toHaveLength(4);
    await waitFor(() =>
      expect(infosystemTemplatesQuote).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ kind: 'development' }),
        }),
      ),
    );
  });

  it("opens the chosen template's details", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await user.click(
      await screen.findByRole('button', {
        name: 'Details of Three-tier web application',
      }),
    );
    expect(modal.openDialog).toHaveBeenCalledWith(expect.anything(), {
      resolve: expect.objectContaining({
        template: expect.objectContaining({ uuid: 'tpl-1' }),
      }),
      size: 'xl',
    });
  });
});

describe('TemplateCalculator platforms and services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.search = 'customer=org-1';
    mockCategories();
    vi.mocked(infosystemTemplatesList).mockResolvedValue({
      data: [TEMPLATE],
    } as any);
    vi.mocked(customersRetrieve).mockResolvedValue({
      data: { uuid: 'org-1', name: 'Tax Board' },
    } as any);
    vi.mocked(infosystemTemplatesQuote).mockResolvedValue({
      data: quote('off-a', '120.00'),
    } as any);
    vi.mocked(infosystemTemplatesPlatformsList).mockResolvedValue({
      data: [
        {
          key: 'kubernetes',
          name: 'Kubernetes',
          description: 'Containers.',
          category_uuid: 'cat-k8s',
          category_title: 'Containers',
        },
        {
          key: 'virtual-machines',
          name: 'Virtual machines',
          description: 'Virtual machines.',
          category_uuid: 'cat-vm',
          category_title: 'Virtual machines',
        },
      ],
    } as any);
    vi.mocked(infosystemTemplatesServiceOfferingsList).mockResolvedValue({
      data: [
        {
          uuid: 'svc-1',
          name: 'Consulting',
          description: '',
          category_uuid: 'cat-c',
          category_title: 'Consultancy',
          provider_name: 'Cloud provider',
          plans: [
            {
              uuid: 'plan-1',
              name: 'Time and materials',
              unit: 'month',
              components: [
                {
                  type: 'days',
                  name: 'Consultant days',
                  measured_unit: 'days',
                  billing_type: 'limit',
                  limit_period: 'total',
                  price: '800',
                  amount: '0',
                  quantity: true,
                  charge: 'one_time',
                },
                {
                  type: 'kickoff',
                  name: 'Kick-off',
                  measured_unit: '',
                  billing_type: 'one',
                  limit_period: 'month',
                  price: '500',
                  amount: '1',
                  quantity: false,
                  charge: 'one_time',
                },
              ],
            },
          ],
        },
      ],
    } as any);
    vi.mocked(infosystemTemplatesServiceQuote).mockImplementation(
      ({ body }) =>
        Promise.resolve({
          data: {
            monthly: '0.00',
            one_time: String(
              500 + 800 * Number(body.services[0].quantities.days || 0),
            ),
            services: body.services.map((item) => ({
              key: item.key,
              offering_uuid: 'svc-1',
              offering_name: 'Consulting',
              category_title: 'Consultancy',
              plan_uuid: 'plan-1',
              plan_name: 'Time and materials',
              monthly: '0.00',
              one_time: String(500 + 800 * Number(item.quantities.days || 0)),
              lines: [],
            })),
          },
        }) as any,
    );
  });

  it('prices the compute functions on the platform chosen', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await screen.findByRole('combobox', { name: 'Offering for application' });
    // Kubernetes, the first platform, is chosen from the start.
    expect(screen.getByRole('button', { name: /Kubernetes/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(infosystemTemplatesQuote).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ platform: 'cat-k8s' }),
      }),
    );
    await user.click(screen.getByRole('button', { name: /Virtual machines/ }));
    await waitFor(() =>
      expect(infosystemTemplatesQuote).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ platform: 'cat-vm' }),
        }),
      ),
    );
  });

  it('prices a service beside the infrastructure, once and monthly', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await screen.findByRole('combobox', { name: 'Offering for application' });
    await user.click(screen.getByRole('button', { name: 'Add service' }));
    expect(screen.getByText('Kick-off: €500.00 once')).toBeInTheDocument();
    const days = screen.getByLabelText('Consultant days of Consulting');
    await user.clear(days);
    await user.type(days, '10');
    await waitFor(() =>
      expect(infosystemTemplatesServiceQuote).toHaveBeenLastCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            customer: 'org-1',
            services: [
              expect.objectContaining({
                offering: 'svc-1',
                plan: 'plan-1',
                quantities: { days: '10' },
              }),
            ],
          }),
        }),
      ),
    );
    expect(await screen.findByText('plus €8,500.00 once')).toBeInTheDocument();
  });
});

describe('TemplateCalculator without an organization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.search = '';
    mockCategories();
    vi.mocked(infosystemTemplatesList).mockResolvedValue({
      data: [TEMPLATE],
    } as any);
    vi.mocked(infosystemTemplatesQuote).mockResolvedValue({
      data: quote('off-a', '120.00'),
    } as any);
  });

  it('prices at list prices, and creating needs an organization', async () => {
    renderWithProviders(<TemplateCalculator />);
    expect(
      await screen.findByRole('radio', { name: /List prices/ }),
    ).toBeChecked();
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

describe('TemplateCalculator with functions of your own', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.search = 'customer=org-1';
    mockCategories();
    vi.mocked(infosystemTemplatesList).mockResolvedValue({
      data: [TEMPLATE],
    } as any);
    vi.mocked(customersRetrieve).mockResolvedValue({
      data: { uuid: 'org-1', name: 'Tax Board' },
    } as any);
    vi.mocked(infosystemTemplatesQuote).mockResolvedValue({
      data: quote('off-a', '120.00'),
    } as any);
    // Each function of the draft priced as the template's one function.
    vi.mocked(infosystemTemplatesDraftQuote).mockImplementation(({ body }) => {
      const base = quote('off-a', '120.00');
      return Promise.resolve({
        data: {
          ...base,
          components: body.components.map((item) => ({
            ...base.components[0],
            uuid: item.uuid,
            name: item.name,
            sizing: item.sizing,
            count: item.count,
          })),
        },
      }) as any;
    });
  });

  const lastDraft = () =>
    vi.mocked(infosystemTemplatesDraftQuote).mock.lastCall[0].body;

  it('prices functions put together from the start', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await user.click(
      await screen.findByRole('button', { name: 'Add your own functions' }),
    );
    const name = await screen.findByLabelText('Function name');
    await user.clear(name);
    await user.type(name, 'web');
    const vcpu = screen.getByLabelText('vCPU of web');
    await user.clear(vcpu);
    await user.type(vcpu, '2');
    const count = screen.getByLabelText('How many of web');
    await user.clear(count);
    await user.type(count, '3');
    await waitFor(() =>
      expect(lastDraft()).toEqual(
        expect.objectContaining({
          customer: 'org-1',
          kind: 'production',
          components: [
            expect.objectContaining({
              name: 'web',
              category: 'cat-vm',
              sizing: { vcpu: 2 },
              count: 3,
            }),
          ],
        }),
      ),
    );
    expect(
      await screen.findByRole('combobox', { name: 'Offering for web' }),
    ).toBeInTheDocument();
  });

  it('leaves out a function until it has a name of its own', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await user.click(
      await screen.findByRole('button', { name: 'Add your own functions' }),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Add function' }),
    );
    const names = screen.getAllByLabelText('Function name');
    await user.clear(names[1]);
    await user.type(names[1], 'Function 1');
    expect(
      screen.getByText('Another function has this name.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(lastDraft().components.map((item) => item.name)).toEqual([
        'Function 1',
      ]),
    );
  });

  it('moves to the functions once added, and back to a template', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await user.click(
      await screen.findByRole('button', { name: 'Add your own functions' }),
    );
    // The button is gone, so the keyboard goes on in the first function.
    expect(await screen.findByLabelText('Function name')).toHaveFocus();
    expect(
      screen.queryByRole('button', { name: 'Add your own functions' }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /^Three-tier web application/ }),
    );
    expect(screen.queryByLabelText('Function name')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add your own functions' }),
    ).toBeInTheDocument();
  });

  it('opens on the functions when there is no template', async () => {
    vi.mocked(infosystemTemplatesList).mockResolvedValue({ data: [] } as any);
    renderWithProviders(<TemplateCalculator />);
    expect(await screen.findByLabelText('Function name')).not.toHaveFocus();
    expect(screen.queryByText('Starting point')).not.toBeInTheDocument();
  });

  it('starts an infosystem from them', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TemplateCalculator />);
    await user.click(
      await screen.findByRole('button', { name: 'Add your own functions' }),
    );
    await screen.findByRole('combobox', { name: 'Offering for Function 1' });
    await user.click(screen.getByRole('button', { name: 'Create infosystem' }));
    expect(modal.openDialog).toHaveBeenCalledWith(expect.anything(), {
      resolve: expect.objectContaining({
        components: [expect.objectContaining({ name: 'Function 1' })],
      }),
    });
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
      environments: [
        { key: 'test', name: 'Test' },
        { key: 'staging', name: 'Staging' },
        { key: 'production', name: 'Production' },
      ],
      running: ['production'],
      excluded: {},
      sizingText: () => '4 vCPU',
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
      '4 vCPU',
      '1',
      '30.00',
      '4 vCPU',
      '1',
      '30.00',
      '4 vCPU',
      '1',
      '120.00',
    ]);
    expect(rows).toContainEqual(['Test: per month', '30.00']);
    expect(rows).toContainEqual(['Production yearly', '1440.00']);
    expect(rows.flat()).not.toContain('Total to go-live');
    expect(fileSlug('Three-tier web application')).toBe(
      'three-tier-web-application',
    );
  });
});
