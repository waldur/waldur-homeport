import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactNode } from 'react';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';
import { PropertyList } from 'waldur-ui';

import { ComponentEditRow2 } from './ComponentEditRow';

const component = {
  type: 'cpu_hours',
  name: 'CPU Core Hours',
  measured_unit: 'hours',
  min_value: 1000,
  max_value: 500000,
  prices: [],
} as any;

const renderPropertyRow = (row: ReactNode) =>
  renderWithProviders(
    <Form onSubmit={vi.fn()}>{() => <PropertyList>{row}</PropertyList>}</Form>,
  );

describe('ComponentEditRow2', () => {
  it('associates the row label with the amount input', () => {
    renderPropertyRow(<ComponentEditRow2 component={component} hidePrices />);
    expect(screen.getByLabelText('CPU Core Hours')).toHaveRole('spinbutton');
  });

  it('passes the field meta through so the limit error is shown', async () => {
    renderPropertyRow(<ComponentEditRow2 component={component} hidePrices />);
    const input = screen.getByLabelText('CPU Core Hours');
    await userEvent.type(input, '10');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(
      'hours Value should not be lesser than 1000.',
    );
  });

  it('marks an amount above the maximum invalid and describes it', async () => {
    renderPropertyRow(<ComponentEditRow2 component={component} hidePrices />);
    const input = screen.getByLabelText('CPU Core Hours');
    expect(input).toHaveAttribute('aria-invalid', 'false');

    await userEvent.type(input, '600000');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/500000|500,000/);
  });
});
