import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsList,
  infosystemDependenciesCreate,
  infosystemDependenciesList,
  infosystemDependenciesPartialUpdate,
  infosystemsDetectDependencies,
} from 'waldur-js-client';

import { useNotify } from '@/store/notify';
import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';

import { DependencyDialog } from './DependencyDialog';
import { TopologyView } from './TopologyPage';

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'E-service platform',
  customer: 'org-1',
  project: 'p-1',
} as any;

const component = (uuid: string, name: string, role: string, count = 1) => ({
  uuid,
  name,
  role,
  kind: 'bound',
  live_bindings_count: count,
  details_hidden: false,
});

const COMPONENTS = [
  component('c-api', 'api', 'application', 2),
  component('c-db', 'db', 'database'),
  component('c-lb', 'lb', 'load-balancer'),
  component('c-worker', 'worker', 'application'),
  component('c-api-v', 'api volumes', 'other', 4),
];

const dependency = (
  uuid: string,
  from: string,
  to: string,
  port: number,
  change: Record<string, unknown> = {},
) => ({
  uuid,
  infosystem: 'is-1',
  from_component: `c-${from}`,
  from_component_name: from,
  to_component: `c-${to}`,
  to_component_name: to,
  type: 'depends_on',
  criticality: 'hard',
  port,
  protocol: 'tcp',
  origin: 'user',
  confirmed: true,
  dismissed: false,
  detail: {},
  ...change,
});

const CONFIRMED = [
  dependency('d-1', 'api', 'db', 5432),
  dependency('d-2', 'lb', 'api', 443),
];
const SUGGESTED = dependency('d-3', 'worker', 'db', 5432, {
  origin: 'detected',
  confirmed: false,
});
const DISMISSED = dependency('d-4', 'lb', 'db', 22, {
  origin: 'detected',
  confirmed: false,
  dismissed: true,
});

const answer = (rows) =>
  vi.mocked(infosystemDependenciesList).mockResolvedValue({
    data: rows,
  } as any);

// The connections table keeps its state in the store.
const renderView = (canManage: boolean) =>
  renderWithProviders(
    <Provider store={store}>
      <TopologyView infosystem={INFOSYSTEM} canManage={canManage} />
    </Provider>,
  );

const table = () => screen.getByRole('table');

describe('Topology tab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemComponentsList).mockResolvedValue({
      data: COMPONENTS,
    } as any);
  });

  it('shows a reader the graph and the list, suggestions marked, and no controls', async () => {
    answer([...CONFIRMED, SUGGESTED, DISMISSED]);
    renderView(false);
    const graph = await screen.findByTestId('topology-graph');
    // The volumes are a chip on the card of api, not a card.
    expect(
      within(graph)
        .getAllByTestId('topology-node')
        .map((node) => node.firstChild.textContent),
    ).toEqual(expect.arrayContaining(['lb', 'api', 'db', 'worker']));
    expect(within(graph).getAllByTestId('topology-node')).toHaveLength(4);
    expect(within(graph).getByTestId('volume-chip')).toHaveTextContent(
      '+ 4 volumes',
    );
    // Dismissed edges are left out; the suggestion is dashed.
    expect(
      within(graph)
        .getAllByTestId('topology-edge')
        .map((edge) => edge.getAttribute('data-state')),
    ).toEqual(['confirmed', 'confirmed', 'pending']);
    expect(screen.getByTestId('topology-counts')).toHaveTextContent(
      '2 confirmed connections · 1 suggestion to review',
    );
    await waitFor(() =>
      expect(within(table()).getAllByRole('row')).toHaveLength(4),
    );
    expect(within(table()).getByText('Suggestion')).toBeInTheDocument();
    expect(within(table()).queryByText(/lb.*db/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Detect connections' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /^Confirm/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add connection' }),
    ).not.toBeInTheDocument();
  });

  it('tells a reader with nothing to see that no connection is recorded', async () => {
    answer([]);
    renderView(false);
    const empty = await screen.findByTestId('topology-empty');
    expect(empty).toHaveTextContent('No connections yet');
    expect(within(empty).queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers a manager detection from the empty state, and refreshes', async () => {
    answer([]);
    vi.mocked(infosystemsDetectDependencies).mockResolvedValue({
      data: { created: [SUGGESTED] },
    } as any);
    renderView(true);
    const empty = await screen.findByTestId('topology-empty');
    answer([SUGGESTED]);
    await userEvent.click(
      within(empty).getByRole('button', { name: 'Detect connections' }),
    );
    expect(infosystemsDetectDependencies).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
    });
    await waitFor(() =>
      expect(useNotify().showSuccess).toHaveBeenCalledWith(
        '1 new connection is suggested.',
      ),
    );
    expect(await screen.findByTestId('topology-graph')).toBeInTheDocument();
    expect(infosystemDependenciesList).toHaveBeenCalledTimes(2);
  });

  it('lets a manager confirm and dismiss a suggestion', async () => {
    answer([...CONFIRMED, SUGGESTED]);
    vi.mocked(infosystemDependenciesPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    renderView(true);
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Confirm worker → db :5432',
      }),
    );
    expect(infosystemDependenciesPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'd-3' },
      body: { confirmed: true },
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Dismiss worker → db :5432' }),
    );
    expect(infosystemDependenciesPartialUpdate).toHaveBeenLastCalledWith({
      path: { uuid: 'd-3' },
      body: { dismissed: true },
    });
    expect(
      screen.getAllByRole('button', { name: 'Detect connections' }),
    ).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Add connection' }),
    ).toBeInTheDocument();
  });

  it('shows the cycle the backend refuses a confirmation for', async () => {
    answer([...CONFIRMED, SUGGESTED]);
    vi.mocked(infosystemDependenciesPartialUpdate).mockRejectedValue({
      status: 400,
      non_field_errors: [
        'This dependency would close a cycle: worker → db → worker.',
      ],
      cycle: ['worker', 'db', 'worker'],
    });
    renderView(true);
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Confirm worker → db :5432',
      }),
    );
    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        'This dependency would close a cycle: worker → db → worker.',
      ),
    );
  });
});

describe('Connection dialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('adds a confirmed connection by hand', async () => {
    const refetch = vi.fn();
    vi.mocked(infosystemDependenciesCreate).mockResolvedValue({
      data: {},
    } as any);
    renderWithProviders(
      <DependencyDialog resolve={{ components: COMPONENTS as any, refetch }} />,
    );
    const save = () => screen.getByRole('button', { name: 'Save' });
    expect(save()).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText('From'), 'c-worker');
    await userEvent.selectOptions(screen.getByLabelText('To'), 'c-db');
    await userEvent.type(screen.getByLabelText('Port'), '5432');
    await userEvent.click(screen.getByRole('radio', { name: /Soft/ }));
    await userEvent.click(save());
    expect(infosystemDependenciesCreate).toHaveBeenCalledWith({
      body: {
        from_component: 'c-worker',
        to_component: 'c-db',
        port: 5432,
        protocol: 'tcp',
        type: 'depends_on',
        criticality: 'soft',
        confirmed: true,
      },
    });
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('names the cycle a new connection would close, and stays open', async () => {
    vi.mocked(infosystemDependenciesCreate).mockRejectedValue({
      status: 400,
      non_field_errors: [
        'This dependency would close a cycle: db → lb → api → db.',
      ],
      cycle: ['db', 'lb', 'api', 'db'],
    });
    renderWithProviders(
      <DependencyDialog
        resolve={{ components: COMPONENTS as any, refetch: vi.fn() }}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText('From'), 'c-db');
    await userEvent.selectOptions(screen.getByLabelText('To'), 'c-lb');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This dependency would close a cycle: db → lb → api → db.',
    );
    expect(useNotify().showErrorResponse).not.toHaveBeenCalled();
  });

  it('edits the type and criticality of a connection', async () => {
    vi.mocked(infosystemDependenciesPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    renderWithProviders(
      <DependencyDialog
        resolve={{
          components: COMPONENTS as any,
          dependency: CONFIRMED[0] as any,
          refetch: vi.fn(),
        }}
      />,
    );
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Connects to/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(infosystemDependenciesPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'd-1' },
      body: {
        type: 'connects_to',
        criticality: 'hard',
        port: 5432,
        protocol: 'tcp',
      },
    });
  });
});
