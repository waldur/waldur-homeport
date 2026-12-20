import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  DeliveryOfferingActions,
  DeliveryResourceActions,
} from './DeliveryHealthActions';

const row: any = {
  offering_uuid: 'off-1',
  offering_name: 'HPC cluster',
  customer_name: 'Provider org',
  flags_not_applied: 0,
  never_confirmed: 0,
  not_verifiable: 0,
  has_problems: true,
  takes_resource_messages: true,
  takes_sync_requests: true,
  agents: [
    {
      uuid: 'agent-old',
      name: 'old-agent',
      version: '1.0.8-rc.5',
      last_run: null,
      problems: ['outdated'],
    },
    {
      uuid: 'agent-new',
      name: 'new-agent',
      version: '1.0.9',
      last_run: '2026-12-19T11:00:00Z',
      problems: [],
    },
  ],
};

const openActions = async (
  user: { is_staff: boolean; is_support: boolean },
  offering = row,
) => {
  const store = configureStore()({ workspace: { user } });
  renderWithProviders(
    <Provider store={store}>
      <DeliveryOfferingActions row={offering} refetch={vi.fn()} />
    </Provider>,
  );
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Actions' }));
};

describe('DeliveryOfferingActions', () => {
  it('lets staff remove only an agent the view marks', async () => {
    await openActions({ is_staff: true, is_support: false });

    expect(
      screen.getByRole('menuitem', { name: /Synchronize resources/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: /Remove agent old-agent/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /Remove agent new-agent/ }),
    ).not.toBeInTheDocument();
  });

  it('disables the offering sync when its agents only poll', async () => {
    await openActions(
      { is_staff: true, is_support: false },
      { ...row, takes_sync_requests: false },
    );

    expect(
      screen.getByRole('menuitem', { name: /Synchronize resources/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('offers support the resync but not the removal', async () => {
    await openActions({ is_staff: false, is_support: true });

    expect(
      screen.getByRole('menuitem', { name: /Synchronize resources/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /Remove agent/ }),
    ).not.toBeInTheDocument();
  });
});

describe('DeliveryResourceActions', () => {
  it('disables the resync when no agent of the offering takes messages', async () => {
    renderWithProviders(
      <DeliveryResourceActions
        row={{ resource_uuid: 'res-1', resource_name: 'acc' } as any}
        reachesAgent={false}
      />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Actions' }));

    expect(
      screen.getByRole('menuitem', { name: /Ask the agent to resync/ }),
    ).toHaveAttribute('aria-disabled', 'true');
  });
});
