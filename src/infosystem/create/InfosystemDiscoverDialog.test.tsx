import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsBind,
  infosystemComponentsCreate,
  infosystemComponentsList,
  infosystemDependenciesCreate,
  infosystemDependenciesList,
  infosystemEnvironmentsDetectDependencies,
  infosystemEnvironmentsDetectProposedDependencies,
  infosystemEnvironmentsDiscover,
  marketplaceResourcesList,
} from 'waldur-js-client';

import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';

import { InfosystemDiscoverDialog } from './InfosystemDiscoverDialog';

vi.mock('@/navigation/title', () => ({ useTitle: vi.fn() }));

const infosystem = {
  uuid: 'is-1',
  name: 'E-services',
  customer: 'org-1',
  customer_name: 'Example Agency',
  project: 'p-1',
  project_name: 'e-services',
};

const vm = (uuid: string, name: string, scope: string, ip: string) => ({
  uuid,
  name,
  state: 'OK',
  offering_type: 'OpenStack.Instance',
  offering_name: 'VMs',
  category_title: 'Virtual machines',
  resource_uuid: scope,
  parent_uuid: null,
  limits: {},
  backend_metadata: { flavor_name: 'm1.medium', internal_ips: [ip] },
});

const resources = [
  vm('r-api', 'api-1', 'aaaa-0001', '10.0.0.5'),
  vm('r-db', 'db-1', 'aaaa-0002', '10.0.0.6'),
  vm('r-old', 'legacy-1', 'aaaa-0003', '10.0.0.7'),
  {
    uuid: 'r-vol',
    name: 'db-1-data',
    state: 'OK',
    offering_type: 'OpenStack.Volume',
    offering_name: 'Volumes',
    category_title: 'Storage',
    resource_uuid: 'bbbb-0001',
    parent_uuid: null,
    limits: {},
    // The machine's scope, as a synced volume names it: bare hex.
    backend_metadata: {
      instance_uuid: 'aaaa0002',
      instance_name: 'db-1',
      size: 20480,
    },
  },
];

const held = [
  {
    uuid: 'r-old',
    name: 'legacy-1',
    state: 'OK',
    project_name: 'e-services',
    plan_name: '',
    component_name: 'app',
    environment_name: 'e-Customs',
    environment_uuid: 'is-9',
  },
];

const suggestion = (name: string, uuid: string, role: string, glob = true) => ({
  name,
  role,
  selector: glob
    ? { type: 'resource', offering_uuid: 'o-vm', name_glob: `${name}-*` }
    : { type: 'manual' },
  expected_min: 1,
  expected_max: 1,
  offering_uuid: 'o-vm',
  offering_name: 'VMs',
  resources: [
    { uuid, name: `${name}-1`, state: 'OK', project_name: '', plan_name: '' },
  ],
});

const discovery = {
  suggestions: [
    suggestion('api', 'r-api', 'application'),
    suggestion('db', 'r-db', 'database'),
    // The volume as discovery sees it: one component of its own.
    {
      ...suggestion('db-1-data', 'r-vol', 'other', false),
      resources: [
        {
          uuid: 'r-vol',
          name: 'db-1-data',
          state: 'OK',
          project_name: '',
          plan_name: '',
        },
      ],
    },
  ],
  held: [],
};

const continueButton = () => screen.getByRole('button', { name: 'Continue' });
/** The current step of the wizard's stepper. */
const stepIndicator = () =>
  within(screen.getByRole('group', { name: 'Form progress' }))
    .getAllByRole('listitem')
    .find((item) => item.getAttribute('data-state') === 'current');

const refetch = vi.fn();

const renderPage = (target: object = infosystem) =>
  // The resource table keeps its state in the store.
  renderWithProviders(
    <Provider store={store}>
      <InfosystemDiscoverDialog
        resolve={{ infosystem: target as any, refetch }}
      />
    </Provider>,
  );

/** The table row of a resource. */
const rowOf = (name: string) =>
  screen.getAllByRole('row').find((row) => within(row).queryByText(name));

const tick = async (name: string) => {
  await screen.findByText(name);
  await userEvent.click(
    within(rowOf(name)).getByRole('checkbox', { name: 'Select row' }),
  );
};

/** The two virtual machines no infosystem holds; the volume comes along. */
const fillScope = async () => {
  await tick('api-1');
  await tick('db-1');
};

const toTopology = async () => {
  await fillScope();
  await userEvent.click(continueButton());
  await screen.findAllByTestId('draft-component');
  await userEvent.click(continueButton());
  await screen.findByTestId('topology-summary');
};

const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries');

describe('InfosystemDiscoverDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemComponentsList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(infosystemEnvironmentsDetectDependencies).mockResolvedValue(
      {} as any,
    );
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: resources,
    } as any);
    vi.mocked(infosystemEnvironmentsDiscover).mockImplementation(({ body }) =>
      Promise.resolve({
        data: body.resources ? discovery : { suggestions: [], held },
      } as any),
    );
    vi.mocked(
      infosystemEnvironmentsDetectProposedDependencies,
    ).mockResolvedValue({
      data: {
        dependencies: [
          {
            from_component: 'api',
            to_component: 'db',
            type: 'depends_on',
            criticality: 'hard',
            port: 5432,
            protocol: 'tcp',
            detail: {
              source: 'security_groups',
              rules: [{ security_group: 'db-sg', remote_group: 'api-sg' }],
            },
          },
        ],
      },
    } as any);
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemComponentsBind).mockResolvedValue({} as any);
    vi.mocked(infosystemDependenciesCreate).mockResolvedValue({
      data: { uuid: 'd-1' },
    } as any);
  });

  it('adds volumes of chosen machines and keeps held resources out of the way', async () => {
    renderPage();
    await fillScope();

    expect(
      screen.getByText(
        '1 volume attached to selected VMs was added automatically.',
      ),
    ).toBeInTheDocument();
    const volumeRow = rowOf('db-1-data');
    expect(within(volumeRow).getByText('Auto')).toBeInTheDocument();
    expect(
      within(volumeRow).getByRole('checkbox', { name: 'Select row' }),
    ).toBeChecked();

    // Held by another infosystem: hidden until asked for, and then not
    // to be chosen.
    expect(screen.queryByText('legacy-1')).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'Show resources already in an infosystem (1)',
      }),
    );
    await screen.findByText('legacy-1');
    const heldRow = rowOf('legacy-1');
    expect(within(heldRow).getByText('In e-Customs')).toBeInTheDocument();
    await userEvent.click(
      within(heldRow).getByRole('checkbox', { name: 'Select row' }),
    );
    expect(
      within(rowOf('legacy-1')).getByRole('checkbox', { name: 'Select row' }),
    ).not.toBeChecked();

    // The table's own toolbar counts the choice; what it is goes beside.
    expect(screen.getByText(/\(3\) Selected/)).toBeInTheDocument();
    expect(screen.getByTestId('scope-selected')).toHaveTextContent(
      'Virtual machines: 2 · Volumes: 1',
    );

    // Taken out by hand, the volume stays out.
    await userEvent.click(
      within(rowOf('db-1-data')).getByRole('checkbox', { name: 'Select row' }),
    );
    expect(await screen.findByText(/\(2\) Selected/)).toBeInTheDocument();
    expect(screen.getByTestId('scope-selected')).toHaveTextContent(
      'Virtual machines: 2',
    );
    expect(
      within(rowOf('db-1-data')).getByRole('checkbox', { name: 'Select row' }),
    ).not.toBeChecked();
  });

  it('chooses every free resource of the page at once, and clears them', async () => {
    renderPage();
    await screen.findByText('api-1');
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Select all rows' }),
    );
    // The volume of db-1 is among the rows; the held machine is hidden.
    expect(await screen.findByText(/\(3\) Selected/)).toBeInTheDocument();
    for (const name of ['api-1', 'db-1', 'db-1-data']) {
      expect(
        within(rowOf(name)).getByRole('checkbox', { name: 'Select row' }),
      ).toBeChecked();
    }
    await userEvent.click(
      screen.getByRole('button', { name: 'Clear selection' }),
    );
    await waitFor(() =>
      expect(
        within(rowOf('api-1')).getByRole('checkbox', { name: 'Select row' }),
      ).not.toBeChecked(),
    );
    // With no machine chosen, the volume is listed again only on request.
    await waitFor(() =>
      expect(screen.queryByText('db-1-data')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/\(\d+\) Selected/)).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Show volumes (1)' }),
    );
    await screen.findByText('db-1-data');
    expect(
      within(rowOf('db-1-data')).getByRole('checkbox', { name: 'Select row' }),
    ).not.toBeChecked();
  });

  it('discovers for an infosystem of the whole organization, with no project', async () => {
    renderPage({ ...infosystem, project: null, project_name: null });
    await toTopology();
    expect(infosystemEnvironmentsDiscover).toHaveBeenCalledWith({
      body: {
        customer: 'org-1',
        project: undefined,
        resources: ['r-api', 'r-db', 'r-vol'],
      },
    });
    expect(
      infosystemEnvironmentsDetectProposedDependencies,
    ).toHaveBeenCalledWith({
      body: expect.objectContaining({ customer: 'org-1', project: undefined }),
    });
  });

  it('walks the steps and adds what the manifest shows', async () => {
    renderPage();
    await fillScope();
    expect(stepIndicator()).toHaveTextContent('Scope');
    await userEvent.click(continueButton());

    // Components: the volume joins its machine's side, not one of its own.
    expect(await screen.findAllByTestId('draft-component')).toHaveLength(3);
    expect(screen.getByDisplayValue('db volumes')).toBeInTheDocument();
    expect(infosystemEnvironmentsDiscover).toHaveBeenCalledWith({
      body: {
        customer: 'org-1',
        project: 'p-1',
        resources: ['r-api', 'r-db', 'r-vol'],
      },
    });
    expect(stepIndicator()).toHaveTextContent('Components and roles');
    await userEvent.click(continueButton());

    // Topology: confirm the detected connection.
    const summary = await screen.findByTestId('topology-summary');
    expect(summary).toHaveTextContent(
      'We detected 1 possible connection from security group rules. Confirm whether it is a real dependency — 0 of 1 confirmed.',
    );
    // The graph: the volumes of db are a chip on its card, not a card, and
    // the suggested connection is a dashed edge with its port.
    const graph = screen.getByTestId('topology-graph');
    expect(
      within(graph)
        .getAllByTestId('topology-node')
        .map((node) => node.textContent),
    ).toEqual(['apiApplication1 resource', 'dbDatabase1 resource+ 1 volume']);
    const [edge] = within(graph).getAllByTestId('topology-edge');
    expect(edge).toHaveAttribute('data-state', 'pending');
    expect(within(graph).getByTestId('topology-edge-label')).toHaveTextContent(
      ':5432',
    );
    expect(
      screen.getByText('Detected from security groups'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(summary).toHaveTextContent('1 of 1 confirmed');
    expect(within(graph).getByTestId('topology-edge')).toHaveAttribute(
      'data-state',
      'confirmed',
    );
    expect(screen.getByText('Confirmed dependency')).toBeInTheDocument();
    await userEvent.click(continueButton());

    // Review: the manifest, and Edit links back to each step.
    const manifest = screen.getByTestId('manifest');
    for (const line of [
      'name: E-services',
      'project: e-services',
      '- name: api',
      'name_glob: api-*',
      'type: manual',
      'from: api',
      'to: db',
      'port: 5432',
      'type: depends_on',
      'criticality: hard',
    ]) {
      expect(manifest).toHaveTextContent(line);
    }
    await userEvent.click(
      screen.getByRole('button', { name: 'Edit Components and roles' }),
    );
    expect(stepIndicator()).toHaveTextContent('Components and roles');
    expect(screen.getByDisplayValue('db volumes')).toBeInTheDocument();
    await userEvent.click(continueButton());
    await userEvent.click(continueButton());

    await userEvent.click(
      screen.getByRole('button', { name: 'Add components' }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    // The Topology page shows the new connections.
    expect(invalidate).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['InfosystemDependencies', 'is-1'] }),
    );
    expect(infosystemComponentsCreate).toHaveBeenCalledTimes(3);
    expect(infosystemComponentsCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({ environment: 'is-1', name: 'api' }),
    });
    expect(infosystemComponentsBind).toHaveBeenCalledWith({
      path: { uuid: 'c-db volumes' },
      body: { resource: 'r-vol' },
    });
    expect(infosystemDependenciesCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({
        from_component: 'c-api',
        to_component: 'c-db',
        port: 5432,
        type: 'depends_on',
        criticality: 'hard',
        confirmed: true,
      }),
    });
    // Detected ones go through detection on the infosystem, to keep their
    // path and rules.
    expect(infosystemEnvironmentsDetectDependencies).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
    });
  });

  it('counts dismissed connections and leaves them out of the manifest', async () => {
    renderPage();
    await toTopology();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.getByTestId('topology-summary')).toHaveTextContent(
      '0 of 1 confirmed',
    );
    expect(screen.getByText('Dismissed')).toBeInTheDocument();
    await userEvent.click(continueButton());
    expect(screen.getByTestId('review-summary')).toHaveTextContent(
      '0 confirmed dependencies, 1 dismissed, 0 not reviewed',
    );
    expect(screen.getByTestId('review-summary')).toHaveTextContent(
      'E-services in e-services: 3 resources, 1 of them added automatically',
    );
    expect(screen.getByTestId('manifest')).toHaveTextContent(
      'dependencies: []',
    );
  });

  it('sets the type and criticality of the selected connection', async () => {
    renderPage();
    await toTopology();
    await userEvent.click(
      screen.getByRole('button', { name: /^api → db : 5432/ }),
    );
    const panel = screen.getByTestId('connection-panel');
    await userEvent.click(
      within(panel).getByRole('radio', { name: /Connects to/ }),
    );
    await userEvent.click(within(panel).getByRole('radio', { name: /Soft/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await userEvent.click(continueButton());
    expect(screen.getByTestId('manifest')).toHaveTextContent(
      'type: connects_to',
    );
    expect(screen.getByTestId('manifest')).toHaveTextContent(
      'criticality: soft',
    );
  });

  it('keeps new components off the names the infosystem has', async () => {
    vi.mocked(infosystemComponentsList).mockResolvedValue({
      data: [{ name: 'api' }],
    } as any);
    renderPage();
    await fillScope();
    await waitFor(() => expect(continueButton()).toBeEnabled());
    await userEvent.click(continueButton());
    expect(await screen.findByDisplayValue('api 2')).toBeInTheDocument();

    // Renamed to the taken name, the step will not go on.
    const field = screen.getByDisplayValue('api 2');
    await userEvent.clear(field);
    await userEvent.type(field, 'api');
    expect(
      screen.getByText(
        'The infosystem has a component with this name already.',
      ),
    ).toBeInTheDocument();
    expect(continueButton()).toBeDisabled();
  });

  it('reports what failed, and retries only that', async () => {
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      body.name === 'db'
        ? Promise.reject({ name: ['Name is taken.'] })
        : Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    renderPage();
    await toTopology();
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await userEvent.click(continueButton());
    await userEvent.click(
      screen.getByRole('button', { name: 'Add components' }),
    );

    expect(
      await screen.findByText(
        'Some parts were not added: fix what failed and try again.',
      ),
    ).toBeInTheDocument();
    const results = screen.getByTestId('save-results');
    expect(results).toHaveTextContent('Component: db');
    expect(results).toHaveTextContent('Name is taken.');
    expect(results).toHaveTextContent(
      'Not saved: one of its components is missing.',
    );
    expect(refetch).not.toHaveBeenCalled();
    expect(infosystemDependenciesCreate).not.toHaveBeenCalled();

    // Fixed: only the missing parts are created.
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemComponentsCreate).mockClear();
    await userEvent.click(
      screen.getByRole('button', { name: 'Add components' }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(infosystemComponentsCreate).toHaveBeenCalledTimes(1);
    expect(infosystemComponentsCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({ name: 'db' }),
    });
    expect(infosystemDependenciesCreate).toHaveBeenCalledTimes(1);
  });
  it('marks weak connections, their path, and the notices of detection', async () => {
    const via = { network: 'app-net', subnet: 'app-subnet' };
    vi.mocked(
      infosystemEnvironmentsDetectProposedDependencies,
    ).mockResolvedValue({
      data: {
        dependencies: [
          {
            from_component: 'api',
            to_component: 'db',
            type: 'depends_on',
            criticality: 'hard',
            port: 5432,
            protocol: 'tcp',
            confidence: 'high',
            detail: {
              confidence: 'high',
              via,
              rules: [
                {
                  security_group: 'db-sg',
                  remote_group: 'api-sg',
                  protocol: 'tcp',
                  from_port: 5432,
                  to_port: 5432,
                  via,
                  egress: 'none recorded',
                },
              ],
            },
          },
          {
            from_component: 'api',
            to_component: 'db',
            type: 'depends_on',
            criticality: 'hard',
            port: 6432,
            protocol: 'tcp',
            confidence: 'low',
            detail: {
              confidence: 'low',
              reason: 'rule admits the whole subnet/range',
              via: { router: 'edge-router', subnet: 'a', to_subnet: 'b' },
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
          },
        ],
        hints: [
          {
            from_component: 'db volumes',
            to_component: 'api',
            port: null,
            protocol: null,
            confidence: 'low',
            reason: 'rule admits any port from the group',
            rule: { security_group: 'api-sg', remote_group: 'db-sg' },
            via,
          },
        ],
        broad_rules: [
          {
            to_component: 'db',
            port: 6432,
            protocol: 'tcp',
            cidr: '10.0.0.0/24',
            security_group: 'db-sg',
            sources_count: 1,
            summarized: false,
          },
        ],
        unfiltered_ports: [
          { component: 'api', instance: 'api-1', port: 'p', ips: [] },
        ],
      },
    } as any);
    renderPage();
    await toTopology();

    const summary = screen.getByTestId('topology-summary');
    expect(summary).toHaveTextContent(
      'From security group rules: 1 likely connection, 1 weak one. Weak ones stay unconfirmed until you confirm them — 0 of 2 confirmed.',
    );
    const [likely, weak] = screen.getAllByTestId('connection');
    expect(within(likely).queryByTestId('weak-badge')).not.toBeInTheDocument();
    expect(within(likely).getByTestId('connection-via')).toHaveTextContent(
      'via network app-net / subnet app-subnet',
    );
    expect(within(weak).getByTestId('weak-badge')).toHaveTextContent('Weak');
    expect(within(weak).getByTestId('connection-via')).toHaveTextContent(
      'via router edge-router, from subnet a to b',
    );
    const graph = screen.getByTestId('topology-graph');
    expect(
      within(graph)
        .getAllByTestId('topology-edge')
        .map((edge) => edge.getAttribute('data-look')),
    ).toEqual(['pending', 'weak']);

    // Confirming the likely ones leaves the weak one to the user.
    await userEvent.click(
      screen.getByRole('button', { name: 'Confirm the likely ones (1)' }),
    );
    expect(summary).toHaveTextContent('1 of 2 confirmed');
    expect(
      within(weak).getByText('Detected from security groups'),
    ).toBeInTheDocument();

    // The panel: the rule that made the weak edge, both sides of it.
    await userEvent.click(
      within(weak).getByRole('button', { name: /api → db : 6432/ }),
    );
    const panel = screen.getByTestId('connection-panel');
    expect(panel).toHaveTextContent(
      'Weak: the rule admits a whole subnet or range',
    );
    expect(within(panel).getByTestId('connection-rule')).toHaveTextContent(
      'Ingress: db-sg admits 10.0.0.0/24 on tcp/6432Egress: the default egress rule lets any traffic out',
    );

    expect(screen.getByTestId('broad-rule-notice')).toHaveTextContent(
      'db admits 10.0.0.0/24 on port 6432 from 1 component: connections from it are uncertain.',
    );
    expect(screen.getByTestId('unfiltered-notice')).toHaveTextContent(
      'Traffic to api is not filtered by security groups',
    );

    // A hint added without a port becomes a confirmed connection of the user.
    await userEvent.click(
      screen.getByRole('button', {
        name: /Possible connections not suggested/,
      }),
    );
    const hint = screen.getByTestId('detection-hint');
    expect(hint).toHaveTextContent('db volumes → api');
    expect(hint).toHaveTextContent('port unknown');
    await userEvent.click(
      within(hint).getByRole('button', { name: /as a connection/ }),
    );
    expect(screen.getAllByTestId('connection')).toHaveLength(3);
    expect(
      screen.getByRole('button', { name: 'db volumes → api' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('detection-hints')).not.toBeInTheDocument();
  });

  it('shows where resources live, and keeps a chosen tenant only on request', async () => {
    const tenant = {
      uuid: 'r-tenant',
      name: 'registry-prod',
      state: 'OK',
      offering_type: 'OpenStack.Tenant',
      offering_name: 'Cloud',
      category_title: 'Private clouds',
      resource_uuid: 'cccc-0001',
      parent_uuid: null,
      limits: {},
      backend_metadata: {},
    };
    const container = {
      uuid: 'r-tenant',
      name: 'registry-prod',
      state: 'OK',
      project_name: 'e-services',
      plan_name: '',
      offering_uuid: 'o-cloud',
      offering_name: 'Cloud',
      offering_type: 'OpenStack.Tenant',
    };
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: [
        ...resources.map((resource) =>
          resource.uuid === 'r-api'
            ? { ...resource, parent_uuid: 'r-tenant' }
            : resource,
        ),
        tenant,
      ],
    } as any);
    vi.mocked(infosystemEnvironmentsDiscover).mockImplementation(({ body }) =>
      Promise.resolve({
        data: body.resources
          ? { ...discovery, containers: [container] }
          : { suggestions: [], held, containers: [container] },
      } as any),
    );
    renderPage();
    await fillScope();
    const row = rowOf;
    expect(row('api-1')).toHaveTextContent('in tenant registry-prod');

    await userEvent.click(
      within(row('registry-prod')).getByRole('checkbox', {
        name: 'Select row',
      }),
    );
    expect(
      within(row('registry-prod')).getByTestId('container-note'),
    ).toHaveTextContent(
      'registry-prod is a tenant: it holds the components rather than being one.',
    );
    await userEvent.click(continueButton());

    const message = await screen.findByTestId('container-message');
    expect(message).toHaveTextContent(
      'registry-prod is a tenant: it holds the components rather than being one.',
    );
    expect(screen.getAllByTestId('draft-component')).toHaveLength(3);
    expect(screen.getAllByTestId('draft-component')[0]).toHaveTextContent(
      'in tenant registry-prod',
    );
    await userEvent.click(
      within(message).getByRole('button', {
        name: 'Keep registry-prod as a component',
      }),
    );
    expect(screen.getAllByTestId('draft-component')).toHaveLength(4);
    expect(screen.getByDisplayValue('registry-prod')).toBeInTheDocument();
    expect(screen.queryByTestId('container-message')).not.toBeInTheDocument();
  });

  it('uses a component of another infosystem through a resource it holds', async () => {
    const lb = vm('r-lb', 'registry-lb-1', 'aaaa-0009', '10.0.0.2');
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: [...resources, lb],
    } as any);
    const shareable = {
      uuid: 'r-lb',
      name: 'registry-lb-1',
      state: 'OK',
      project_name: 'e-services',
      plan_name: '',
      component_name: 'registry-lb',
      environment_name: 'Population registry',
      environment_uuid: 'is-7',
      component_uuid: 'owner-lb',
      can_reference: true,
    };
    vi.mocked(infosystemEnvironmentsDiscover).mockImplementation(({ body }) =>
      Promise.resolve({
        data: body.resources
          ? discovery
          : { suggestions: [], held: [...held, shareable] },
      } as any),
    );
    renderPage();
    await fillScope();

    // Listed without asking for held resources, and marked as shareable.
    await tick('registry-lb-1');
    expect(
      within(rowOf('registry-lb-1')).getByTestId('shareable-badge'),
    ).toHaveTextContent('Shared: registry-lb from Population registry');
    expect(screen.getByTestId('scope-selected')).toHaveTextContent(
      '1 component shared from another infosystem',
    );
    // A held resource whose component cannot be shared stays hidden.
    expect(rowOf('legacy-1')).toBeUndefined();
    await userEvent.click(continueButton());

    const reference = await screen.findByTestId('draft-reference');
    expect(reference).toHaveTextContent(
      'Shared from Population registry: registry-lb',
    );
    expect(screen.getByDisplayValue('registry-lb')).toBeInTheDocument();
    // Not suggested as a component of its own: the resource is not chosen.
    expect(infosystemEnvironmentsDiscover).toHaveBeenCalledWith({
      body: {
        customer: 'org-1',
        project: 'p-1',
        resources: ['r-api', 'r-db', 'r-vol'],
      },
    });
    await userEvent.click(continueButton());

    // Detection sees the owner's resource as the reference's.
    await screen.findByTestId('topology-summary');
    expect(
      infosystemEnvironmentsDetectProposedDependencies,
    ).toHaveBeenCalledWith({
      body: expect.objectContaining({
        components: expect.arrayContaining([
          { name: 'registry-lb', resources: ['r-lb'] },
        ]),
      }),
    });
    const node = screen
      .getAllByTestId('topology-node')
      .find((item) => item.textContent.includes('registry-lb'));
    expect(node).toHaveAttribute('data-state', 'reference');
    expect(node).toHaveTextContent('from Population registry');
    await userEvent.click(continueButton());

    expect(screen.getByTestId('manifest')).toHaveTextContent('kind: reference');
    await userEvent.click(
      screen.getByRole('button', { name: 'Add components' }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(infosystemComponentsCreate).toHaveBeenCalledWith({
      body: {
        environment: 'is-1',
        name: 'registry-lb',
        role: 'other',
        kind: 'reference',
        referenced: 'owner-lb',
      },
    });
    expect(infosystemComponentsBind).not.toHaveBeenCalledWith(
      expect.objectContaining({ body: { resource: 'r-lb' } }),
    );
  });
});
