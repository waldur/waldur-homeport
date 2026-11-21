import { screen } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { PlanTotalsVisibilityProvider } from './planTotalsVisibility';
import { TabbedPlanComponents } from './TabbedPlanComponents';

const cores = {
  type: 'cores',
  name: 'Cores',
  measured_unit: 'cores',
  billing_type: 'limit',
  limit_period: 'month',
  min_value: 1,
  max_value: 64,
};

const plan = {
  uuid: 'plan-1',
  url: 'https://example.com/plans/plan-1/',
  name: 'Small',
  prices: { cores: '3' },
  quotas: {},
  components: [{ ...cores, price: '3', amount: 0 }],
} as any;

const offering = {
  uuid: 'offering-1',
  type: 'Marketplace.Basic',
  name: 'VMs',
  components: [cores],
  plans: [plan],
} as any;

const editor = () => (
  <Form
    onSubmit={() => undefined}
    initialValues={{ plan, limits: { cores: 4 } }}
  >
    {({ values }) => (
      <TabbedPlanComponents
        offering={offering}
        plan={plan}
        limits={values.limits}
      />
    )}
  </Form>
);

describe('plan totals visibility', () => {
  it('shows the totals by default, as the order form has them', () => {
    renderWithProviders(editor());
    expect(screen.getAllByText(/Total/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Cost: .* per cores/)).toBeInTheDocument();
  });

  it('hides every total but keeps the unit price when told to', () => {
    renderWithProviders(
      <PlanTotalsVisibilityProvider value={false}>
        {editor()}
      </PlanTotalsVisibilityProvider>,
    );
    expect(screen.queryByText(/Total/)).not.toBeInTheDocument();
    expect(screen.getByText(/Cost: .* per cores/)).toBeInTheDocument();
    expect(screen.getByRole('spinbutton')).toHaveValue(4);
  });
});
