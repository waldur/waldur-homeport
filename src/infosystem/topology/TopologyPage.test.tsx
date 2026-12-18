import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsList,
  infosystemDependenciesCreate,
  infosystemDependenciesList,
  infosystemDependenciesPartialUpdate,
  infosystemEnvironmentsDetectDependencies,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';

import { DependencyDialog } from './DependencyDialog';
import { ConnectionsDialog, TopologyView } from './TopologyPage';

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
  environment: 'is-1',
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

// The connections open in a dialog from the Actions menu; rendered here
// as the dialog it is.
const openConnections = (canManage: boolean) =>
  renderWithProviders(
    <Provider store={store}>
      <ConnectionsDialog resolve={{ infosystem: INFOSYSTEM, canManage }} />
    </Provider>,
  );

// The page's own Actions menu comes before the rows' menus.
const pageActions = async () =>
  (await screen.findAllByRole('button', { name: 'Actions' }))[0];

// Detection is in the Actions menu while there are connections.
const detectFromMenu = async () => {
  await userEvent.click(await pageActions());
  await userEvent.click(
    await screen.findByRole('menuitem', { name: 'Detect connections' }),
  );
};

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
        .map(
          (node) => within(node).getByTestId('topology-node-name').textContent,
        ),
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
    openConnections(false);
    await waitFor(() =>
      expect(within(table()).getAllByRole('row')).toHaveLength(4),
    );
    expect(within(table()).getByText('Suggestion')).toBeInTheDocument();
    expect(within(table()).queryByText(/lb.*db/)).not.toBeInTheDocument();
    await userEvent.click(await pageActions());
    expect(
      screen.queryByRole('menuitem', { name: 'Detect connections' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: 'Download SVG' }),
    ).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(
      screen.queryByRole('button', { name: /^Confirm/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add connection' }),
    ).not.toBeInTheDocument();
  });

  it('marks a connection no security-group rule admits any more', async () => {
    answer([
      dependency('d-1', 'api', 'db', 5432, {
        origin: 'detected',
        unbacked_since: '2026-12-12T10:00:00Z',
      }),
      dependency('d-2', 'lb', 'api', 443),
    ]);
    openConnections(false);
    await waitFor(() =>
      expect(within(table()).getAllByRole('row')).toHaveLength(3),
    );
    expect(within(table()).getAllByText('No rule admits it')).toHaveLength(1);
  });

  it('tells a reader with nothing to see that no connection is recorded', async () => {
    answer([]);
    renderView(false);
    const empty = await screen.findByTestId('topology-empty');
    expect(empty).toHaveTextContent('No connections yet');
    expect(within(empty).queryByRole('button')).not.toBeInTheDocument();
  });

  it('draws the components before any connection is recorded', async () => {
    answer([]);
    renderView(true);
    const graph = await screen.findByTestId('topology-graph');
    expect(within(graph).getByText('lb')).toBeInTheDocument();
    expect(screen.getByTestId('topology-empty')).toHaveTextContent(
      'No connections yet',
    );
  });

  it('offers a manager detection from the empty state, and refreshes', async () => {
    answer([]);
    vi.mocked(infosystemEnvironmentsDetectDependencies).mockResolvedValue({
      data: { created: [SUGGESTED] },
    } as any);
    renderView(true);
    const empty = await screen.findByTestId('topology-empty');
    answer([SUGGESTED]);
    await userEvent.click(
      within(empty).getByRole('button', { name: 'Detect connections' }),
    );
    expect(infosystemEnvironmentsDetectDependencies).toHaveBeenCalledWith({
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

  it('asks for a second component before offering any connection', async () => {
    answer([]);
    vi.mocked(infosystemComponentsList).mockResolvedValue({
      data: COMPONENTS.slice(0, 1),
    } as any);
    renderView(true);
    const empty = await screen.findByTestId('topology-needs-components');
    expect(empty).toHaveTextContent('Add components first');
    expect(
      within(empty).getByRole('link', { name: 'Go to components' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('topology-empty')).not.toBeInTheDocument();
    // Nothing to show, detect or add: no Actions menu at all.
    expect(
      screen.queryByRole('button', { name: 'Actions' }),
    ).not.toBeInTheDocument();
  });

  it('lets a manager confirm and dismiss a suggestion', async () => {
    answer([...CONFIRMED, SUGGESTED]);
    vi.mocked(infosystemDependenciesPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    renderView(true);
    openConnections(true);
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
    await userEvent.click(await pageActions());
    expect(
      screen.getAllByRole('menuitem', { name: 'Detect connections' }),
    ).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    expect(
      screen.getByRole('button', { name: 'Add connection' }),
    ).toBeInTheDocument();
  });

  it('opens a component for a manager on a click, and not for a reader', async () => {
    answer([...CONFIRMED]);
    renderView(true);
    await userEvent.click(
      await screen.findByRole('button', { name: /^Edit api:/ }),
    );
    const { openDialog } = useModal();
    expect(vi.mocked(openDialog).mock.calls.at(-1)[1].resolve).toEqual(
      expect.objectContaining({
        component: expect.objectContaining({ name: 'api' }),
      }),
    );
  });

  it('lets a manager reach a connection and a component from the keyboard', async () => {
    answer([...CONFIRMED]);
    renderView(true);
    const graph = await screen.findByTestId('topology-graph');
    const edge = await within(graph).findByRole('button', {
      name: /^Edit connection api → db :5432/,
    });
    // A card names its role, its single point of failure and its count.
    expect(
      within(graph).getByRole('button', {
        name: 'Edit db: Database, single point of failure, 1 resource',
      }),
    ).toBeInTheDocument();
    edge.focus();
    await userEvent.keyboard('{Enter}');
    expect(vi.mocked(useModal().openDialog).mock.calls[0][1].resolve).toEqual(
      expect.objectContaining({ dependency: CONFIRMED[0] }),
    );
  });

  it('draws no clickable components for a reader', async () => {
    answer([...CONFIRMED]);
    renderView(false);
    await screen.findByTestId('topology-graph');
    expect(
      screen.queryByRole('button', { name: /^Edit api/ }),
    ).not.toBeInTheDocument();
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
    openConnections(true);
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

describe('Topology tab: confidence and detection notes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemComponentsList).mockResolvedValue({
      data: COMPONENTS,
    } as any);
  });

  const WEAK = dependency('d-5', 'worker', 'db', 6432, {
    origin: 'detected',
    confirmed: false,
    detail: {
      confidence: 'low',
      reason: 'rule admits the whole subnet/range',
      via: { network: 'app-net', subnet: 'app-subnet' },
      rules: [
        {
          security_group: 'db-sg',
          cidr: '10.0.0.0/24',
          protocol: 'tcp',
          from_port: 6432,
          to_port: 6432,
          egress: 'default',
        },
      ],
    },
  });

  it('marks a stored weak suggestion, draws it dotted, and gives its path', async () => {
    answer([...CONFIRMED, SUGGESTED, WEAK]);
    renderView(false);
    const graph = await screen.findByTestId('topology-graph');
    expect(
      within(graph)
        .getAllByTestId('topology-edge')
        .map((edge) => edge.getAttribute('data-look')),
    ).toEqual(['confirmed', 'confirmed', 'pending', 'weak']);
    expect(screen.getByTestId('topology-counts')).toHaveTextContent(
      '2 confirmed connections · 2 suggestions to review · 1 of them weak',
    );
    openConnections(false);
    await waitFor(() =>
      expect(within(table()).getByTestId('weak-badge')).toBeInTheDocument(),
    );
    expect(
      within(table()).getByText('via network app-net / subnet app-subnet'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('topology-text')).toHaveTextContent(
      'worker depends on db on port 6432, weak suggestion, hard.',
    );
  });

  it('shows what detection said beside the connections, and adds a hint', async () => {
    answer([...CONFIRMED]);
    vi.mocked(infosystemEnvironmentsDetectDependencies).mockResolvedValue({
      data: {
        created: [],
        hints: [
          {
            from_component: 'worker',
            to_component: 'api',
            port: 8080,
            protocol: 'tcp',
            confidence: 'low',
            reason: 'the egress rules of the source do not admit it',
            rule: { security_group: 'api-sg', remote_group: 'worker-sg' },
            via: { network: 'app-net' },
          },
        ],
        broad_rules: [
          {
            to_component: 'db',
            port: 5432,
            protocol: 'tcp',
            cidr: '10.0.0.0/24',
            security_group: 'db-sg',
            sources_count: 7,
            summarized: true,
          },
        ],
        unfiltered_ports: [
          { component: 'lb', instance: 'lb-1', port: 'p', ips: ['10.0.0.9'] },
        ],
      },
    } as any);
    vi.mocked(infosystemDependenciesCreate).mockResolvedValue({
      data: {},
    } as any);
    renderView(true);
    await detectFromMenu();
    expect(await screen.findByTestId('broad-rule-notice')).toHaveTextContent(
      'db admits 10.0.0.0/24 on port 5432 from 7 components: connections from it are uncertain. None were suggested; add them by hand if they are real.',
    );
    expect(screen.getByTestId('unfiltered-notice')).toHaveTextContent(
      'Traffic to lb is not filtered by security groups: connections to and from it can’t be detected.',
    );
    await userEvent.click(
      screen.getByRole('button', {
        name: /Possible connections not suggested/,
      }),
    );
    const hint = screen.getByTestId('detection-hint');
    expect(hint).toHaveTextContent(
      'the egress rules of the source do not admit it · via network app-net',
    );
    answer([...CONFIRMED, dependency('d-9', 'worker', 'api', 8080)]);
    await userEvent.click(
      within(hint).getByRole('button', { name: /as a connection/ }),
    );
    expect(infosystemDependenciesCreate).toHaveBeenCalledWith({
      body: {
        from_component: 'c-worker',
        to_component: 'c-api',
        port: 8080,
        protocol: 'tcp',
        type: 'depends_on',
        criticality: 'hard',
        confirmed: true,
      },
    });
    // Covered now: the hint is gone, the notices stay.
    await waitFor(() =>
      expect(screen.queryByTestId('detection-hints')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('broad-rule-notice')).toBeInTheDocument();
  });
});

describe('Connections dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemComponentsList).mockResolvedValue({
      data: COMPONENTS,
    } as any);
  });

  it('edits and adds a connection in place, never replacing the dialog', async () => {
    answer([...CONFIRMED]);
    openConnections(true);
    const rows = await screen.findByRole('table');
    await waitFor(() =>
      expect(
        within(rows).getAllByRole('button', { name: 'Actions' }),
      ).toHaveLength(2),
    );
    await userEvent.click(
      within(table()).getAllByRole('button', { name: 'Actions' })[0],
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Edit' }),
    );
    expect(await screen.findByTestId('dependency-editor')).toHaveTextContent(
      'Edit connection',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Add connection' }),
    );
    expect(screen.getByTestId('dependency-editor')).toHaveTextContent(
      'Add connection',
    );
    expect(useModal().openDialog).not.toHaveBeenCalled();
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
    await userEvent.selectOptions(screen.getByLabelText('Source'), 'c-worker');
    await userEvent.selectOptions(screen.getByLabelText('Target'), 'c-db');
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
    await userEvent.selectOptions(screen.getByLabelText('Source'), 'c-db');
    await userEvent.selectOptions(screen.getByLabelText('Target'), 'c-lb');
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
    expect(screen.queryByLabelText('Source')).not.toBeInTheDocument();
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
