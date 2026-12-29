import { screen } from '@testing-library/react';
import { Form } from 'react-final-form';
import { afterEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import { TabbedPlanComponents } from './TabbedPlanComponents';

const plan = {
  uuid: 'plan-1',
  name: 'Standard',
  unit: 'month',
  prices: { cpu: 7, storage: 3 },
  quotas: {},
} as any;

const offering = {
  uuid: 'offering-1',
  plans: [plan],
  components: [
    {
      type: 'cpu',
      name: 'CPU',
      measured_unit: 'cores',
      billing_type: 'limit',
      limit_period: 'month',
    },
    {
      type: 'storage',
      name: 'Storage',
      measured_unit: 'GB',
      billing_type: 'one',
      is_prepaid: true,
    },
  ],
} as any;

const renderPlan = () =>
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      initialValues={{ plan, limits: { cpu: 2, storage: 1 } }}
    >
      {() => <TabbedPlanComponents offering={offering} />}
    </Form>,
  );

describe('TabbedPlanComponents in the portal', () => {
  const { FEATURES } = ENV;
  const settings = { ...ENV.plugins.WALDUR_CORE };

  afterEach(() => {
    ENV.FEATURES = FEATURES;
    ENV.plugins.WALDUR_CORE = { ...settings };
  });

  it("shows prices in the deployment's currency", () => {
    ENV.plugins.WALDUR_CORE.CURRENCY_NAME = 'USD';
    renderPlan();
    expect(screen.getAllByText(/\$14\.00/).length).toBeGreaterThan(0);
  });

  it('leaves out the price of a limit and the tabs where prices are hidden', () => {
    ENV.FEATURES = { marketplace: { conceal_prices: true } };
    renderPlan();
    expect(screen.getByText('CPU')).toBeInTheDocument();
    expect(screen.queryByText(/14\.00/)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('asks for a start date when the setting is %s', (enabled, count) => {
    ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE = enabled;
    renderPlan();
    expect(screen.queryAllByText('Start date')).toHaveLength(count);
    expect(screen.getByText('Subscription period')).toBeInTheDocument();
  });
});

describe('TabbedPlanComponents with a prepaid component', () => {
  const originalFeatures = ENV.FEATURES;
  afterEach(() => {
    ENV.FEATURES = originalFeatures;
  });

  const prepaidPlan = { ...plan, prices: { gpu: 7, gpu_extra: 9 } };
  const offering = {
    uuid: 'offering-1',
    plans: [prepaidPlan],
    components: [
      {
        type: 'gpu',
        name: 'GPU hours',
        measured_unit: 'hours',
        billing_type: 'one',
        is_prepaid: true,
        overage_component: 'gpu_extra',
      },
      {
        type: 'gpu_extra',
        name: 'Extra GPU hours',
        measured_unit: 'hours',
        billing_type: 'usage',
      },
    ],
  } as any;

  const renderPrepaid = (props: {
    viewMode?: boolean;
    concealBillingInfo?: boolean;
  }) =>
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        initialValues={{ plan: prepaidPlan, limits: { gpu: 10 } }}
      >
        {() => (
          <TabbedPlanComponents
            offering={offering}
            plan={prepaidPlan}
            limits={{ gpu: 10 }}
            {...props}
          />
        )}
      </Form>,
    );

  const expectRowsWithoutPrices = () => {
    expect(screen.getByText('GPU hours')).toBeInTheDocument();
    expect(screen.getByText('Extra GPU hours')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/cost|total|\d\.\d\d/i);
  };

  it('shows the prices of the component and of its overage', () => {
    renderPrepaid({});

    expect(screen.getByText(/Cost: .*7\.00.* per hours/)).toBeInTheDocument();
    expect(screen.getByText(/Cost: .*9\.00.* per hours/)).toBeInTheDocument();
    expect(screen.getByText(/Total: .*70\.00/)).toBeInTheDocument();
  });

  it('hides them in the order form when the caller hides prices', () => {
    renderPrepaid({ concealBillingInfo: true });

    expectRowsWithoutPrices();
    expect(screen.getByDisplayValue('10')).toBeInTheDocument();
    expect(screen.getByText('Subscription period')).toBeInTheDocument();
  });

  it('hides them in the read-only view when the caller hides prices', () => {
    renderPrepaid({ concealBillingInfo: true, viewMode: true });

    expectRowsWithoutPrices();
    expect(screen.getByText(/10 hours/)).toBeInTheDocument();
  });

  it('hides them when the deployment conceals prices', () => {
    ENV.FEATURES = { marketplace: { conceal_prices: true } } as any;
    renderPrepaid({});

    expectRowsWithoutPrices();
  });
});
