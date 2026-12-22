import { screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { marketplaceSiteAgentConnectionStatsRetrieve } from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { DrawerProvider } from '@/drawer/DrawerContext';
import { setTableQueryRows } from '@/table/mockTableQuery';
import { renderWithProviders } from '@/test/harness';

import { AgentIdentityExpandableRow } from './AgentIdentityExpandableRow';

// Serves the rows given to setTableQueryRows (none by default); no request fires.
vi.mock(
  'waldur-table/src/useTableQuery',
  () => import('@/table/mockTableQuery'),
);

const AGENT_UUID = 'agent-1';
const CONSUMER_QUEUE = 'consumer_0dc92ac0518e4604a2e27ff11120df6c';

const identity = {
  uuid: AGENT_UUID,
  name: 'agent-slurm-1',
  config_file_content: '',
  dependencies: [],
  services: [],
} as any;

const mockStore = configureStore();
const makeStore = (queues: any[]) => {
  setTableQueryRows(queues);
  return mockStore({
    tables: {
      [`AgentQueues-${AGENT_UUID}`]: {
        loading: false,
        pagination: {
          pageSize: 10,
          resultCount: queues.length,
          currentPage: 1,
        },
        toggled: {},
        activeColumns: {},
        columnPositions: [],
      },
    },
  });
};

const agentWith = (queues: any[]) => ({
  agents: [
    {
      uuid: AGENT_UUID,
      name: 'agent-slurm-1',
      offering_uuid: 'off-1',
      offering_name: 'SLURM cluster',
      version: '1.0',
      last_restarted: '2026-08-01T00:00:00Z',
      services: [],
      event_subscriptions: [],
      queues,
    },
  ],
  summary: {},
});

const renderRow = (queues: any[], row = identity) =>
  renderWithProviders(
    <Provider store={makeStore(queues)}>
      <DrawerProvider>
        <AgentIdentityExpandableRow row={row} />
      </DrawerProvider>
    </Provider>,
  );

describe('AgentIdentityExpandableRow', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('shows the unified consumer queue with backlog and connection', async () => {
    const queues = [
      {
        name: CONSUMER_QUEUE,
        messages: 5,
        consumers: 1,
        object_type: null,
        kind: 'consumer',
      },
    ];
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith(queues),
    } as any);

    renderRow(queues);

    expect(await screen.findByText('Unified consumer')).toBeInTheDocument();
    expect(screen.getByText(CONSUMER_QUEUE)).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
  });

  it('flags a queue nobody is draining', async () => {
    const queues = [
      {
        name: CONSUMER_QUEUE,
        messages: 12,
        consumers: 0,
        object_type: null,
        kind: 'consumer',
      },
    ];
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith(queues),
    } as any);

    renderRow(queues);

    expect(await screen.findByText('Not connected')).toBeInTheDocument();
  });

  it('shows a warning when the agent has no queue', async () => {
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith([]),
    } as any);

    renderRow([]);

    expect(await screen.findByText('No queue found')).toBeInTheDocument();
  });

  it('does not flag a polling-only agent for having no queue', async () => {
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith([]),
    } as any);

    renderRow([], {
      ...identity,
      services: [
        { uuid: 's-1', name: 'order_process', mode: 'order_process' },
        { uuid: 's-2', name: 'report', mode: 'report' },
      ],
    });

    expect(await screen.findByText('Polling only')).toBeInTheDocument();
    expect(screen.queryByText('No queue found')).not.toBeInTheDocument();
  });

  it('warns when an event-processing agent has no queue', async () => {
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith([]),
    } as any);

    renderRow([], {
      ...identity,
      services: [{ uuid: 's-1', name: 'event_process', mode: 'event_process' }],
    });

    expect(await screen.findByText('No queue found')).toBeInTheDocument();
  });

  // RabbitMQ without statistics: whether the agent reads its queue is unknown.
  it('does not call an agent not connected when its consumers are unknown', async () => {
    const queues = [
      {
        name: CONSUMER_QUEUE,
        messages: 0,
        consumers: null,
        object_type: null,
        kind: 'consumer',
      },
    ];
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith(queues),
    } as any);

    renderRow(queues);

    expect(await screen.findByText(CONSUMER_QUEUE)).toBeInTheDocument();
    expect(screen.queryByText('Not connected')).not.toBeInTheDocument();
    expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0);
  });

  it('warns when a service has no mode', async () => {
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith([]),
    } as any);

    renderRow([], {
      ...identity,
      services: [
        { uuid: 's-1', name: 'order_process', mode: 'order_process' },
        { uuid: 's-2', name: 'agent', mode: null },
      ],
    });

    expect(await screen.findByText('No queue found')).toBeInTheDocument();
  });

  // Every process of the offering shares the identity, and polling ones
  // register on every cycle: each service shows when it was last active.
  it('shows when each service was last active', async () => {
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockResolvedValue({
      data: agentWith([]),
    } as any);

    renderRow([], {
      ...identity,
      services: [
        {
          uuid: 's-1',
          name: 'report',
          mode: 'report',
          state: 'Active',
          created: '2026-12-13T20:11:21Z',
          modified: '2026-12-21T08:34:25Z',
        },
      ],
    });

    expect(
      await screen.findByRole('columnheader', { name: /Last activity/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(formatDateTime('2026-12-21T08:34:25Z')),
    ).toBeInTheDocument();
  });

  it('degrades gracefully when connection stats fail', async () => {
    vi.mocked(marketplaceSiteAgentConnectionStatsRetrieve).mockRejectedValue(
      new Error('503'),
    );

    renderRow([]);

    expect(
      await screen.findByText('Unable to load connection data'),
    ).toBeInTheDocument();
    // The rest of the row still renders.
    expect(screen.getByText('Services')).toBeInTheDocument();
  });
});
