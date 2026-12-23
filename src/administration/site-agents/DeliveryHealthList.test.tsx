import { screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { describe, expect, it, vi } from 'vitest';

import { DrawerProvider } from '@/drawer/DrawerContext';
import { setTableQueryRows } from '@/table/mockTableQuery';
import { renderWithProviders } from '@/test/harness';

import { DeliveryHealthList } from './DeliveryHealthList';

// Serves the rows given to setTableQueryRows (none by default); no request fires.
vi.mock(
  'waldur-table/src/useTableQuery',
  () => import('@/table/mockTableQuery'),
);

const row = {
  offering_uuid: 'off-1',
  offering_name: 'HPC cluster',
  customer_name: 'Provider org',
  flags_not_applied: 3,
  never_confirmed: 0,
  not_verifiable: 1,
  has_problems: true,
  sync: {
    status: 'behind',
    total: 246,
    synced: 40,
    synced_last_hour: 9,
    unconfirmed: 169,
    due: 37,
    last_requested_at: '2026-12-22T10:00:00Z',
    last_synced_at: '2026-12-22T10:00:00Z',
  },
  agents: [
    {
      uuid: 'agent-1',
      name: 'slurm-agent',
      version: '1.0.8-rc.5',
      last_run: '2026-12-19T11:00:00Z',
      problems: ['outdated'],
    },
  ],
};

const renderList = (rows: any[]) => {
  setTableQueryRows(rows);
  const store = configureStore()({
    workspace: { user: { is_staff: true } },
    tables: {
      SiteAgentDeliveryHealth: {
        loading: false,
        pagination: { pageSize: 10, resultCount: rows.length, currentPage: 1 },
        toggled: {},
        activeColumns: {},
        columnPositions: [],
        query: '',
      },
    },
  });
  return renderWithProviders(
    <Provider store={store}>
      <DrawerProvider>
        <DeliveryHealthList portal={null} />
      </DrawerProvider>
    </Provider>,
  );
};

describe('DeliveryHealthList', () => {
  it('shows the counts per offering and why an agent is a problem', async () => {
    renderList([row]);

    expect(await screen.findByText('HPC cluster')).toBeInTheDocument();
    expect(screen.getByText('Provider org')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('slurm-agent 1.0.8-rc.5')).toBeInTheDocument();
    expect(screen.getByText('Outdated')).toBeInTheDocument();
  });

  it('says when an offering has no agent registered', async () => {
    renderList([{ ...row, agents: [] }]);

    expect(await screen.findByText('No agent registered')).toBeInTheDocument();
  });

  it('shows how far the sync has come', async () => {
    renderList([row]);

    expect(await screen.findByText('Behind')).toBeInTheDocument();
    expect(screen.getByText('40 of 246')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Resources in sync' }),
    ).toHaveAttribute('aria-valuenow', '16');
  });

  it('shows the other columns when the backend sends no progress', async () => {
    renderList([{ ...row, sync: undefined }]);

    expect(await screen.findByText('HPC cluster')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows no progress for an offering no agent serves', async () => {
    renderList([{ ...row, sync: { ...row.sync, status: 'not_served' } }]);

    expect(await screen.findByText('Not served')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
