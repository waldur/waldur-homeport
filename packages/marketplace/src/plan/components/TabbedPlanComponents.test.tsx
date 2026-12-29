import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { TabbedPlanComponents } from './TabbedPlanComponents';

const component = (type: string, limit_period: string) => ({
  type,
  name: type,
  measured_unit: 'hours',
  billing_type: 'limit',
  limit_period,
});

const plan = {
  uuid: 'plan-1',
  name: 'Standard',
  unit: 'month',
  prices: { cpu: 1, storage: 2 },
  quotas: {},
} as any;

const renderComponents = (components: any[], inDialog?: boolean) =>
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      initialValues={{ plan, limits: { cpu: 10, storage: 5 } }}
    >
      {() => (
        <TabbedPlanComponents
          currency="EUR"
          offering={{ uuid: 'offering-1', components, plans: [plan] } as any}
          plan={plan}
          limits={{ cpu: 10, storage: 5 }}
          inDialog={inDialog}
        />
      )}
    </Form>,
  );

describe('TabbedPlanComponents', () => {
  it('titles the rows of a single period in a dialog, without a tab', () => {
    renderComponents([component('cpu', 'total')], true);

    expect(
      screen.getByRole('heading', { name: 'One time cost' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('keeps the tabs in a dialog when there are several periods', () => {
    renderComponents(
      [component('cpu', 'total'), component('storage', 'month')],
      true,
    );

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'One time cost',
      'Monthly cost',
    ]);
  });

  it('keeps a single tab elsewhere', () => {
    renderComponents([component('cpu', 'total')]);

    expect(
      screen.getByRole('tab', { name: 'One time cost' }),
    ).toBeInTheDocument();
  });
});
