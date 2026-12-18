import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsList,
  infosystemEnvironmentsEstimate,
  marketplacePlanComponentsList,
} from 'waldur-js-client';

import { renderWithProviders } from '../test/render';

import { PlanWizardView } from './PlanWizard';
import { getStorageKey, ScenarioProvider } from './ScenarioContext';
import { RECALCULATE_DELAY } from './useScenarioEstimate';

// The wizard reads its step from the app's URL.
const route = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock('../router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../router')>()),
  useRoute: () => ({
    page: 'plan-new',
    environmentUuid: 'env',
    params: route.params,
  }),
  navigate: vi.fn(),
}));

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'e-Tax',
  customer: 'org-1',
  customer_name: 'Tax Board',
  project: 'p-1',
} as any;

const COMPONENTS = [
  {
    uuid: 'c-db',
    name: 'database',
    role: 'database',
    kind: 'bound',
    details_hidden: false,
  },
  {
    uuid: 'c-lb',
    name: 'balancer',
    role: 'load-balancer',
    kind: 'planned',
    intended_plan: 'plan-lb',
    details_hidden: false,
  },
  {
    uuid: 'c-far',
    name: 'far away',
    role: 'other',
    kind: 'bound',
    details_hidden: true,
  },
];

const price = (type: string, name: string, unit: string, extra = {}) => ({
  type,
  name,
  measured_unit: unit,
  billing_type: 'limit',
  unit_price: '0.1000000000',
  current: '0.00',
  changed: '0.00',
  difference: '0.00',
  ...extra,
});

const DB = {
  uuid: 'r-db',
  change_index: null,
  name: 'etax-db',
  project_uuid: 'p-1',
  project_name: 'Tax',
  component_uuid: 'c-db',
  component_name: 'database',
  components: [{ uuid: 'c-db', name: 'database' }],
  offering_uuid: 'o-1',
  offering_name: 'Cloud',
  offering_type: 'Marketplace.Basic',
  plan_uuid: 'plan-s',
  plan_name: 'Small',
  plan_unit: 'day',
  changed_plan_uuid: 'plan-s',
  changed_plan_name: 'Small',
  changed_plan_unit: 'day',
  limits: { cores: 16, ram: 64 },
  changed_limits: { cores: 16, ram: 64 },
  current: '248.00',
  changed: '248.00',
  difference: '0.00',
  status: 'unchanged',
  unpriced: false,
  usage_components: [],
  prices: [
    price('cores', 'Cores', 'cores', { current: '49.60', changed: '49.60' }),
    price('ram', 'RAM', 'GB', { current: '198.40', changed: '198.40' }),
  ],
};

const total = (current: string, changed: string) => ({
  current,
  changed,
  difference: (Number(changed) - Number(current)).toFixed(2),
});

const estimate = (overrides = {}) => ({
  year: 2026,
  month: 12,
  monthly: total('1000.00', '1000.00'),
  yearly: total('12000.00', '12000.00'),
  one_off: '0.00',
  environment_current_monthly: '248.00',
  environment_monthly: total('248.00', '248.00'),
  environment_yearly: total('2920.00', '2920.00'),
  other_resources_monthly_difference: '0.00',
  resources: [DB],
  lines: [],
  one_off_lines: [],
  not_estimated: [],
  ...overrides,
});

const RESIZED = estimate({
  environment_monthly: total('248.00', '297.60'),
  resources: [
    {
      ...DB,
      changed_limits: { cores: 32, ram: 64 },
      changed: '297.60',
      difference: '49.60',
      status: 'resized',
      prices: [
        price('cores', 'Cores', 'cores', {
          current: '49.60',
          changed: '99.20',
          difference: '49.60',
        }),
        price('ram', 'RAM', 'GB', { current: '198.40', changed: '198.40' }),
      ],
    },
  ],
});

const sentChanges = () =>
  vi
    .mocked(infosystemEnvironmentsEstimate)
    .mock.calls.map(([options]) => (options as any).body.changes);

const lastChanges = () => sentChanges().at(-1);

const answer = (data: unknown) =>
  vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({ data } as any);

/** The wizard's Adjust step, every action allowed, the database picked. */
const render = () =>
  renderWithProviders(
    <ScenarioProvider infosystemUuid={INFOSYSTEM.uuid}>
      <PlanWizardView infosystem={INFOSYSTEM} />
    </ScenarioProvider>,
  );

const settle = () =>
  act(() => vi.advanceTimersByTimeAsync(RECALCULATE_DELAY + 50));

describe('Adjust step', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.params = new URLSearchParams('step=adjust');
    window.sessionStorage.setItem(
      getStorageKey(INFOSYSTEM.uuid),
      JSON.stringify({
        scenario: { edits: {}, additions: [] },
        goal: 'suggestions',
        picked: ['r-db'],
      }),
    );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(infosystemComponentsList).mockResolvedValue({
      data: COMPONENTS,
    } as any);
    vi.mocked(marketplacePlanComponentsList).mockResolvedValue({
      data: [
        {
          plan_name: 'LB plan',
          offering_uuid: 'o-2',
          offering_name: 'Balancers',
        },
      ],
    } as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    route.params = new URLSearchParams();
    window.sessionStorage.clear();
  });

  const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

  it('lists every component with its resources and their cost', async () => {
    answer(estimate());
    render();
    const table = await screen.findByTestId('bill-of-materials');
    expect(within(table).getByText('database')).toBeInTheDocument();
    expect(within(table).getByText('Database')).toBeInTheDocument();
    expect(
      within(table).getByRole('link', { name: 'etax-db' }),
    ).toBeInTheDocument();
    expect(within(table).getByText('Cloud · Small')).toBeInTheDocument();
    expect(within(table).getByText('16 cores')).toBeInTheDocument();
    expect(within(table).getByText('64 GB RAM')).toBeInTheDocument();
    // Only the picked resources are adjusted: a hidden component is not.
    expect(within(table).queryByText('far away')).not.toBeInTheDocument();
    expect(screen.getByTestId('mini-summary')).toHaveTextContent('0 changes');
    // Nothing is priced until something changes, and no Estimate button.
    expect(
      screen.queryByRole('button', { name: /^estimate$/i }),
    ).not.toBeInTheDocument();
    expect(sentChanges()).toEqual([[]]);
  });

  it('resizes a resource from now to the new value and shows the difference', async () => {
    answer(estimate());
    render();
    const u = user();
    await u.click(await screen.findByRole('button', { name: 'Resize' }));
    const panel = screen.getByTestId('resize-panel');
    expect(within(panel).getByText('16 cores')).toBeInTheDocument();
    expect(
      within(panel).getAllByText('€0.10 per core per day').length,
    ).toBeGreaterThan(0);
    answer(RESIZED);
    const cores = within(panel).getByRole('spinbutton', {
      name: 'New Cores',
    });
    await u.clear(cores);
    await u.type(cores, '32');
    await settle();
    expect(lastChanges()).toEqual([
      { action: 'resize', resource: 'r-db', limits: { cores: 32 } },
    ]);
    expect(await within(panel).findByText('+€49.60')).toBeInTheDocument();
    const row = screen.getByTestId('estimate-resource-row');
    expect(within(row).getByText('Resized')).toBeInTheDocument();
    expect(within(row).getByText('16 → 32 cores')).toBeInTheDocument();
    expect(screen.getByText('1 change')).toBeInTheDocument();
  });

  it('prices a burst of edits once, after the user stops typing', async () => {
    answer(estimate());
    render();
    const u = user();
    await u.click(await screen.findByRole('button', { name: 'Resize' }));
    const cores = screen.getByRole('spinbutton', { name: 'New Cores' });
    const before = sentChanges().length;
    await u.clear(cores);
    await u.type(cores, '2');
    await u.type(cores, '4');
    // Still within the delay: nothing new sent, the old figures stay.
    expect(sentChanges()).toHaveLength(before);
    expect(screen.getByText('Recalculating...')).toBeInTheDocument();
    expect(screen.getAllByText('€248.00').length).toBeGreaterThan(0);
    await settle();
    expect(sentChanges()).toHaveLength(before + 1);
    expect(lastChanges()).toEqual([
      { action: 'resize', resource: 'r-db', limits: { cores: 24 } },
    ]);
  });

  it('toggles a removal and strikes the resource out', async () => {
    answer(estimate());
    render();
    const u = user();
    const row = await screen.findByTestId('estimate-resource-row');
    answer(
      estimate({
        environment_monthly: total('248.00', '0.00'),
        resources: [
          {
            ...DB,
            changed: '0.00',
            difference: '-248.00',
            status: 'removed',
          },
        ],
      }),
    );
    await u.click(within(row).getByRole('button', { name: 'Actions' }));
    await u.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    await settle();
    expect(lastChanges()).toEqual([{ action: 'remove', resource: 'r-db' }]);
    expect(within(row).getByText('Removed')).toBeInTheDocument();
    expect(await within(row).findByText('−€248.00')).toBeInTheDocument();
    // And back.
    await u.click(within(row).getByRole('button', { name: 'Actions' }));
    await u.click(await screen.findByRole('menuitem', { name: 'Keep' }));
    await settle();
    // Back to the unchanged scenario, whose answer is already known.
    expect(within(row).queryByText('Removed')).not.toBeInTheDocument();
    expect(screen.getByText('0 changes')).toBeInTheDocument();
    expect(within(row).queryByText('−€248.00')).not.toBeInTheDocument();
  });

  it('marks a resource whose plan has no price', async () => {
    answer(
      estimate({
        resources: [
          {
            ...DB,
            unpriced: true,
            prices: [],
            current: '0.00',
            changed: '0.00',
          },
        ],
      }),
    );
    render();
    expect(
      await screen.findByText('No price on this plan'),
    ).toBeInTheDocument();
  });

  it('shows usage-based components as chips', async () => {
    answer(
      estimate({
        resources: [
          {
            ...DB,
            usage_components: [
              {
                type: 'traffic',
                name: 'Traffic',
                measured_unit: 'GB',
                unit_price: '0.05',
              },
            ],
          },
        ],
      }),
    );
    render();
    expect(await screen.findByText('Usage-based: Traffic')).toBeInTheDocument();
    expect(screen.getByText('plus usage')).toBeInTheDocument();
  });

  it.each([
    'Prices are not shown in this portal.',
    'The organization does not show billing in its projects.',
  ])('shows the refusal "%s" instead of the plan', async (reason) => {
    vi.mocked(infosystemEnvironmentsEstimate).mockRejectedValue({
      status: 403,
      detail: reason,
    });
    render();
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.queryByTestId('bill-of-materials')).not.toBeInTheDocument();
    expect(screen.queryByText(/unable to/i)).not.toBeInTheDocument();
  });

  it('shows a project member their part, without the organization totals', async () => {
    route.params = new URLSearchParams('step=review');
    answer(
      estimate({
        monthly: null,
        yearly: null,
        environment_current_monthly: null,
        environment_monthly: null,
        environment_yearly: null,
        other_resources_monthly_difference: null,
      }),
    );
    render();
    expect(
      await screen.findByText(/^Cost of this infosystem in your projects in /),
    ).toBeInTheDocument();
    expect(screen.queryByText('Yearly')).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Effect on other resources/),
    ).not.toBeInTheDocument();
  });

  it('says how the change moves the rest of the organization', async () => {
    route.params = new URLSearchParams('step=review');
    answer(estimate({ other_resources_monthly_difference: '-12.50' }));
    render();
    expect(
      await screen.findByText(
        /Effect on other resources of the organization \(shared volume discounts\): −€12.50/,
      ),
    ).toBeInTheDocument();
  });

  it('includes a planned component in the scenario', async () => {
    answer(estimate());
    render();
    const u = user();
    const row = await screen.findByTestId('estimate-planned-row');
    expect(
      await within(row).findByText('Not ordered yet: Balancers · LB plan'),
    ).toBeInTheDocument();
    answer(
      estimate({
        environment_monthly: total('248.00', '348.00'),
        resources: [
          DB,
          {
            ...DB,
            uuid: null,
            change_index: 0,
            name: 'balancer',
            components: [{ uuid: 'c-lb', name: 'balancer' }],
            plan_uuid: null,
            changed_plan_name: 'LB plan',
            current: '0.00',
            changed: '100.00',
            difference: '100.00',
            status: 'added',
          },
        ],
      }),
    );
    await u.click(within(row).getByRole('checkbox', { name: 'Include' }));
    await settle();
    expect(lastChanges()).toEqual([
      { action: 'add', component: 'c-lb', project: 'p-1' },
    ]);
    expect(await within(row).findByText('+€100.00')).toBeInTheDocument();
    expect(within(row).getByText('New')).toBeInTheDocument();
  });

  it('puts a refused change next to its resource', async () => {
    answer(estimate());
    render();
    const u = user();
    const row = await screen.findByTestId('estimate-resource-row');
    vi.mocked(infosystemEnvironmentsEstimate).mockRejectedValue({
      status: 400,
      changes: ['The resource is already being removed.'],
      change_index: '0',
    });
    await u.click(within(row).getByRole('button', { name: 'Actions' }));
    await u.click(await screen.findByRole('menuitem', { name: 'Remove' }));
    await settle();
    expect(
      await within(row).findByText('The resource is already being removed.'),
    ).toBeInTheDocument();
    // The last figures stay on screen.
    expect(screen.getAllByText('€248.00').length).toBeGreaterThan(0);
  });
});
