import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ScienceFieldRow } from './scienceFields';
import { ScienceFieldsField } from './ScienceFieldsField';

const render = (rows: ScienceFieldRow[], disabled = false) =>
  renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      mutators={{ ...arrayMutators }}
      initialValues={{ science_fields: rows }}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <ScienceFieldsField name="science_fields" disabled={disabled} />
        </form>
      )}
    />,
  );

describe('ScienceFieldsField', () => {
  it('shows the running total and marks the primary field', () => {
    render([
      { sub_domain: 'a', share: 30 },
      { sub_domain: 'b', share: 50 },
    ]);

    expect(screen.getAllByTestId('science-field-row')).toHaveLength(2);
    expect(screen.getByTestId('science-fields-total')).toHaveTextContent(
      'Total: 80 of 100%',
    );
    const rows = screen.getAllByTestId('science-field-row');
    expect(rows[1]).toHaveTextContent('Primary');
    expect(rows[0]).not.toHaveTextContent('Primary');
  });

  it('leaves a row without a sub-domain out of the total and the primary', () => {
    render([
      { sub_domain: 'a', share: 70 },
      { sub_domain: null, share: 30 },
    ]);

    expect(screen.getByTestId('science-fields-total')).toHaveTextContent(
      'Total: 70 of 100%',
    );
    expect(screen.queryByText('Primary')).not.toBeInTheDocument();
  });

  it('adds a field taking the share still missing', async () => {
    render([{ sub_domain: 'a', share: 70 }]);
    const user = userEvent.setup();

    await user.click(screen.getByText('Add science field'));

    const shares = screen.getAllByRole('spinbutton');
    expect(shares).toHaveLength(2);
    expect(shares[1]).toHaveValue(30);
    // Counted once a sub-domain is picked for it.
    expect(screen.getByTestId('science-fields-total')).toHaveTextContent(
      'Total: 70 of 100%',
    );
  });

  it('removes a field', async () => {
    render([
      { sub_domain: 'a', share: 50 },
      { sub_domain: 'b', share: 50 },
    ]);
    const user = userEvent.setup();

    await user.click(screen.getAllByRole('button', { name: 'Remove' })[0]);

    expect(screen.getAllByTestId('science-field-row')).toHaveLength(1);
  });

  it('offers no adding or removing while locked', () => {
    render([{ sub_domain: 'a', share: 100 }], true);

    expect(screen.queryByText('Add science field')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });

  it('stops offering more fields at 20', () => {
    render(
      Array.from({ length: 20 }, (_, i) => ({ sub_domain: `s${i}`, share: 5 })),
    );

    expect(screen.queryByText('Add science field')).toBeNull();
  });
});
