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
