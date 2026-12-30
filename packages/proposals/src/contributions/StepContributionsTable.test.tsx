import { renderWithProviders } from '@/test/harness';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import { createTablesStore } from 'waldur-table';

import { StepContributionsTable } from './StepContributionsTable';

const step = { uuid: 's', status: 'active' } as any;
const contribution = (extra = {}) =>
  ({
    uuid: 'c',
    status: 'pending',
    can_fill: true,
    is_per_offering: true,
    offering_name: 'HPC',
    ...extra,
  }) as any;

describe('StepContributionsTable', () => {
  it('keeps an open row, and what is typed in it, when contributions are read again', async () => {
    const user = userEvent.setup();
    let readAgain: () => void = () => undefined;
    const Page = () => {
      const [version, setVersion] = useState(1);
      readAgain = () => setVersion(2);
      return (
        <StepContributionsTable
          step={step}
          contributions={[contribution({ status_note: version })]}
          renderDetails={() => (
            <>
              <span>{`Version ${version}`}</span>
              <input aria-label="Answer" />
            </>
          )}
          renderActions={() => null}
        />
      );
    };
    renderWithProviders(
      <Provider store={createTablesStore()}>
        <Page />
      </Provider>,
    );
    const field = await screen.findByLabelText('Answer');
    await user.type(field, 'Typed');
    act(() => readAgain());
    expect(await screen.findByText('Version 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Answer')).toBe(field);
    expect(field).toHaveValue('Typed');
  });
});
