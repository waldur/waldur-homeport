import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsList,
  infosystemEnvironmentsEstimate,
  infosystemEnvironmentsSuggestionsList,
} from 'waldur-js-client';

import { renderWithProviders } from '../test/render';

import { SuggestionsView } from './PlanPage';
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
    uuid: 'c-x',
    name: 'x-road',
    role: 'other',
    kind: 'bound',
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

const resource = (
  uuid: string,
  name: string,
  component: string,
  extra = {},
) => ({
  uuid,
  change_index: null,
  name,
  project_uuid: 'p-1',
  project_name: 'Tax',
  component_uuid: component,
  component_name: component,
  components: [{ uuid: component, name: component }],
  offering_uuid: 'o-1',
  offering_name: 'Cloud',
  offering_type: 'Marketplace.Basic',
  plan_uuid: 'plan-s',
  plan_name: 'Small',
  plan_unit: 'month',
  changed_plan_uuid: 'plan-s',
  changed_plan_name: 'Small',
  changed_plan_unit: 'month',
  limits: {},
  changed_limits: {},
  current: '200.00',
  changed: '200.00',
  difference: '0.00',
  status: 'unchanged',
  unpriced: false,
  usage_components: [],
  prices: [],
  ...extra,
});

const DB = resource('r-db', 'etax-db', 'c-db');
const XROAD = resource('r-x', 'etax-xroad', 'c-x', {
  current: '1770.00',
  changed: '1770.00',
  plan_name: 'Dedicated',
});

const total = (current: string, changed: string) => ({
  current,
  changed,
  difference: (Number(changed) - Number(current)).toFixed(2),
});

const estimate = (overrides = {}) => ({
  year: 2026,
  month: 12,
  monthly: total('3000.00', '3000.00'),
  yearly: total('36000.00', '36000.00'),
  one_off: '0.00',
  environment_current_monthly: '1970.00',
  environment_monthly: total('1970.00', '1970.00'),
  environment_yearly: total('23640.00', '23640.00'),
  other_resources_monthly_difference: '0.00',
  resources: [DB, XROAD],
  lines: [],
  one_off_lines: [],
  not_estimated: [],
  ...overrides,
});

const SWITCHED = estimate({
  environment_monthly: total('1970.00', '378.00'),
  environment_yearly: total('23640.00', '4536.00'),
  resources: [
    DB,
    {
      ...XROAD,
      changed_plan_name: 'Shared',
      changed_plan_uuid: 'plan-shared',
      changed: '178.00',
      difference: '-1592.00',
      status: 'switched',
    },
  ],
});

const SUGGESTIONS = [
  {
    kind: 'cheaper_plan',
    key: 'cheaper_plan:r-x:plan-shared',
    title: 'etax-xroad costs less on another plan of Cloud',
    detail: 'Switch etax-xroad from Dedicated to Shared',
    component_uuid: 'c-x',
    resource_uuid: 'r-x',
    changes: [{ action: 'switch', resource: 'r-x', plan: 'plan-shared' }],
    monthly_difference: '-1592.00',
    yearly_difference: '-19104.00',
    effective_month: null,
    plan_description: 'Shared cluster, no dedicated support.',
    plus_usage: false,
  },
  {
    kind: 'redundancy',
    key: 'redundancy:c-db',
    title: 'database has no copy on another site',
    detail: 'Add a copy of etax-db on EE03 (Harku)',
    component_uuid: 'c-db',
    resource_uuid: 'r-db',
    changes: [
      { action: 'add', plan: 'plan-ee03', project: 'p-1', name: 'copy' },
    ],
    monthly_difference: '203.00',
    yearly_difference: '2436.00',
    effective_month: null,
    plan_description: '',
    plus_usage: false,
  },
  {
    kind: 'price_change',
    key: 'price_change:r-db',
    title: 'The price of Small changes',
    detail: 'etax-db on Cloud: new price for Cores',
    component_uuid: 'c-db',
    resource_uuid: 'r-db',
    changes: [],
    monthly_difference: '12.00',
    yearly_difference: '144.00',
    effective_month: '2027-01-01',
    plan_description: '',
    plus_usage: false,
  },
];

const answerEstimate = (data: unknown) =>
  vi.mocked(infosystemEnvironmentsEstimate).mockResolvedValue({ data } as any);

const lastChanges = () =>
  (vi.mocked(infosystemEnvironmentsEstimate).mock.calls.at(-1)[0] as any).body
    .changes;

const settle = () =>
  act(() => vi.advanceTimersByTimeAsync(RECALCULATE_DELAY + 50));

const withScenario = (ui: React.ReactElement) =>
  renderWithProviders(
    <ScenarioProvider infosystemUuid={INFOSYSTEM.uuid}>{ui}</ScenarioProvider>,
  );

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(infosystemComponentsList).mockResolvedValue({
    data: COMPONENTS,
  } as any);
  vi.mocked(infosystemEnvironmentsSuggestionsList).mockResolvedValue({
    data: SUGGESTIONS,
  } as any);
  answerEstimate(estimate());
});

afterEach(() => {
  vi.useRealTimers();
});

describe('What could change', () => {
  it('shows the current cost and a card per suggestion', async () => {
    withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    expect(await screen.findByText('What could change')).toBeInTheDocument();
    expect(screen.getByText('€1,970.00')).toBeInTheDocument();
    expect(screen.getByText('€23,640.00')).toBeInTheDocument();
    expect(screen.getByText(/^Priced for /)).toBeInTheDocument();
    const cards = await screen.findAllByTestId('suggestion-card');
    expect(cards).toHaveLength(3);
    const cheaper = cards[0];
    expect(
      within(cheaper).getByText('Cheaper plan in the same offering'),
    ).toBeInTheDocument();
    expect(within(cheaper).getByText('−€1,592.00 / month')).toBeInTheDocument();
    expect(
      within(cheaper).getByText(
        'About the plan: Shared cluster, no dedicated support.',
      ),
    ).toBeInTheDocument();
    // An informational card has its month and nothing to add.
    const price = cards[2];
    expect(within(price).getByText(/^From /)).toBeInTheDocument();
    expect(within(price).queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('adds a suggestion to the scenario and totals the bar', async () => {
    withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    const [cheaper] = await screen.findAllByTestId('suggestion-card');
    const bar = screen.getByTestId('scenario-bar');
    expect(within(bar).getByText(/Scenario: 0 changes/)).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Review' })).toBeDisabled();
    answerEstimate(SWITCHED);
    await user().click(
      within(cheaper).getByRole('checkbox', { name: 'Add to scenario' }),
    );
    await settle();
    expect(lastChanges()).toEqual([
      { action: 'switch', resource: 'r-x', plan: 'plan-shared' },
    ]);
    await waitFor(() =>
      expect(screen.getByTestId('scenario-summary')).toHaveTextContent(
        'Scenario: 1 change · −€1,592.00 / month',
      ),
    );
    expect(within(bar).getByRole('button', { name: 'Review' })).toBeEnabled();
    // Clear empties it again.
    answerEstimate(estimate());
    await user().click(within(bar).getByRole('button', { name: 'Clear' }));
    await settle();
    expect(
      within(cheaper).getByRole('checkbox', { name: 'Add to scenario' }),
    ).not.toBeChecked();
  });

  it('keeps the scenario in the session across a reload', async () => {
    const first = withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    const [cheaper] = await screen.findAllByTestId('suggestion-card');
    await user().click(
      within(cheaper).getByRole('checkbox', { name: 'Add to scenario' }),
    );
    const saved = JSON.parse(
      window.sessionStorage.getItem(getStorageKey(INFOSYSTEM.uuid)),
    );
    expect(saved.scenario.edits['r-x']).toMatchObject({ plan: 'plan-shared' });
    first.unmount();
    withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    const [again] = await screen.findAllByTestId('suggestion-card');
    expect(
      within(again).getByRole('checkbox', { name: 'Add to scenario' }),
    ).toBeChecked();
  });

  it('starts empty when the session storage is unreadable', async () => {
    window.sessionStorage.setItem(getStorageKey(INFOSYSTEM.uuid), '{oops');
    withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    expect(await screen.findByText(/Scenario: 0 changes/)).toBeInTheDocument();
  });

  it('says so when there is nothing to suggest', async () => {
    vi.mocked(infosystemEnvironmentsSuggestionsList).mockResolvedValue({
      data: [],
    } as any);
    withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    expect(await screen.findByText('Nothing to suggest')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Plan a change' }),
    ).toBeInTheDocument();
  });

  it('shows the refusal instead of the costs', async () => {
    const reason = 'The organization does not show billing in its projects.';
    vi.mocked(infosystemEnvironmentsEstimate).mockRejectedValue({
      status: 403,
      detail: reason,
    });
    vi.mocked(infosystemEnvironmentsSuggestionsList).mockRejectedValue({
      status: 403,
      detail: reason,
    });
    withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(screen.queryByTestId('suggestion-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('scenario-bar')).not.toBeInTheDocument();
  });

  it('shows a project member the cost in their projects', async () => {
    answerEstimate(
      estimate({
        monthly: null,
        yearly: null,
        environment_current_monthly: null,
        environment_monthly: null,
        environment_yearly: null,
        other_resources_monthly_difference: null,
      }),
    );
    withScenario(<SuggestionsView infosystem={INFOSYSTEM} />);
    expect(
      await screen.findByText('Monthly cost in your projects'),
    ).toBeInTheDocument();
    // The sum of the resources they see.
    expect(screen.getByText('€1,970.00')).toBeInTheDocument();
    expect(screen.queryByText('Yearly cost')).not.toBeInTheDocument();
  });
});

describe('Plan a change', () => {
  const footer = () => screen.getByTestId('wizard-footer');
  const next = () =>
    user().click(within(footer()).getByRole('button', { name: 'Continue' }));

  it('walks the steps, the goal choosing the suggestions shown', async () => {
    withScenario(<PlanWizardView infosystem={INFOSYSTEM} />);
    expect(
      await screen.findByText('What do you want to achieve?'),
    ).toBeInTheDocument();
    expect(
      within(footer()).getByText('Step 1 of 4 — Goal'),
    ).toBeInTheDocument();
    // No goal yet: nowhere to go.
    expect(
      within(footer()).getByRole('button', { name: 'Continue' }),
    ).toBeDisabled();
    await user().click(screen.getByTestId('goal-reduce'));
    expect(screen.getByTestId('goal-reduce')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await next();
    expect(
      within(footer()).getByText('Step 2 of 4 — Resources'),
    ).toBeInTheDocument();
    const pinned = await screen.findByTestId('pinned-suggestions');
    expect(
      within(pinned)
        .getAllByTestId('suggestion-card')
        .map(
          (card) => within(card).getByText(/^Cheaper|^Redundancy/).textContent,
        ),
    ).toEqual(['Cheaper plan in the same offering']);
    // A hidden component is named, without its resources.
    const picker = screen.getByTestId('resource-picker');
    expect(within(picker).getByText('far away')).toBeInTheDocument();
    expect(
      within(footer()).getByRole('button', { name: 'Continue' }),
    ).toBeDisabled();
    await user().click(
      within(picker).getByRole('checkbox', { name: /etax-db/ }),
    );
    await next();
    expect(
      within(footer()).getByText('Step 3 of 4 — Adjust'),
    ).toBeInTheDocument();
    const table = await screen.findByTestId('bill-of-materials');
    expect(within(table).getByText('etax-db')).toBeInTheDocument();
    expect(within(table).queryByText('etax-xroad')).not.toBeInTheDocument();
    expect(screen.getByTestId('mini-summary')).toHaveTextContent('0 changes');
    // Back keeps the choices.
    await user().click(within(footer()).getByRole('button', { name: 'Back' }));
    expect(
      within(screen.getByTestId('resource-picker')).getByRole('checkbox', {
        name: /etax-db/,
      }),
    ).toBeChecked();
  });

  it('starts from the suggestions when the scenario has some', async () => {
    window.sessionStorage.setItem(
      getStorageKey(INFOSYSTEM.uuid),
      JSON.stringify({
        scenario: {
          edits: {
            'r-x': { plan: 'plan-shared', suggestion: SUGGESTIONS[0].key },
          },
          additions: [],
        },
        month: 'not a month',
        picked: [],
      }),
    );
    answerEstimate(SWITCHED);
    withScenario(<PlanWizardView infosystem={INFOSYSTEM} />);
    expect(await screen.findByTestId('goal-suggestions')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('reviews the changes only, read-only, and orders nothing', async () => {
    window.sessionStorage.setItem(
      getStorageKey(INFOSYSTEM.uuid),
      JSON.stringify({
        scenario: {
          edits: {
            'r-x': { plan: 'plan-shared', suggestion: SUGGESTIONS[0].key },
          },
          additions: [],
        },
        goal: 'suggestions',
        picked: [],
      }),
    );
    answerEstimate(SWITCHED);
    route.params = new URLSearchParams('step=review');
    withScenario(<PlanWizardView infosystem={INFOSYSTEM} />);
    const review = await screen.findByTestId('review-step');
    expect(
      within(footer()).getByText('Step 4 of 4 — Review'),
    ).toBeInTheDocument();
    const table = within(review).getByTestId('bill-of-materials');
    expect(within(table).getByText('etax-xroad')).toBeInTheDocument();
    expect(within(table).queryByText('etax-db')).not.toBeInTheDocument();
    expect(within(table).getByText('Plan changed')).toBeInTheDocument();
    expect(
      within(table).queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
    expect(within(review).getByText('€378.00')).toBeInTheDocument();
    expect(within(review).getByText(/^Nothing is ordered/)).toBeInTheDocument();
    expect(
      within(review).getByLabelText('Changes take effect on'),
    ).toBeInTheDocument();
    for (const name of ['Back to suggestions', 'Export JSON', 'Export CSV']) {
      expect(
        within(footer()).getByRole('button', { name }),
      ).toBeInTheDocument();
    }
    route.params = new URLSearchParams();
  });
});
