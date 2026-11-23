import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsBind,
  infosystemComponentsCreate,
  infosystemDependenciesCreate,
  infosystemsCreate,
  infosystemsDetectProposedDependencies,
  infosystemsDiscover,
  infosystemsPartialUpdate,
  marketplaceResourcesList,
  projectsList,
} from 'waldur-js-client';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';
import { useCustomer } from '@/workspace/hooks';

import { InfosystemCreatePage } from './InfosystemCreatePage';

vi.mock('@/navigation/title', () => ({ useTitle: vi.fn() }));

// The trail reads the organization list permission from the store.
vi.mock('@/navigation/header/breadcrumb/utils', () => ({
  usePresetBreadcrumbItems: () => ({
    getOrganizationsBreadcrumbItem: () => ({ key: 'organizations' }),
    getOrganizationBreadcrumbItem: () => ({ key: 'organization' }),
  }),
}));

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
    infosystem_name: 'e-Customs',
    infosystem_uuid: 'is-9',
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
const stepIndicator = () => screen.getByTestId('step-indicator');

const renderPage = () => renderWithProviders(<InfosystemCreatePage />);

/** Name, project, and the whole Virtual machines group. */
const fillScope = async () => {
  await userEvent.type(screen.getByLabelText(/Infosystem name/), 'E-services');
  await userEvent.selectOptions(
    await screen.findByLabelText(/^Project/),
    await screen.findByRole('option', { name: 'e-services' }),
  );
  await userEvent.click(
    await screen.findByRole('checkbox', { name: /Virtual machines \(3\)/ }),
  );
};

const toTopology = async () => {
  await fillScope();
  await userEvent.click(continueButton());
  await screen.findAllByTestId('draft-component');
  await userEvent.click(continueButton());
  await screen.findByTestId('topology-summary');
};

describe('InfosystemCreatePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'organization-infosystem-create' },
      params: {},
    } as any);
    vi.mocked(useCustomer).mockReturnValue({
      uuid: 'org-1',
      name: 'Example Agency',
    } as any);
    vi.mocked(projectsList).mockResolvedValue({
      data: [{ uuid: 'p-1', name: 'e-services' }],
    } as any);
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: resources,
    } as any);
    vi.mocked(infosystemsDiscover).mockImplementation(({ body }) =>
      Promise.resolve({
        data: body.resources ? discovery : { suggestions: [], held },
      } as any),
    );
    vi.mocked(infosystemsDetectProposedDependencies).mockResolvedValue({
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
    vi.mocked(infosystemsCreate).mockResolvedValue({
      data: { uuid: 'is-new' },
    } as any);
    vi.mocked(infosystemsPartialUpdate).mockResolvedValue({ data: {} } as any);
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemComponentsBind).mockResolvedValue({} as any);
    vi.mocked(infosystemDependenciesCreate).mockResolvedValue({
      data: { uuid: 'd-1' },
    } as any);
  });

  it('adds volumes of chosen machines and keeps held resources out', async () => {
    renderPage();
    await fillScope();

    expect(
      screen.getByText(
        '1 volume attached to selected VMs was added automatically.',
      ),
    ).toBeInTheDocument();
    const volumeRow = screen
      .getAllByTestId('scope-resource')
      .find((row) => row.textContent.includes('db-1-data'));
    expect(within(volumeRow).getByText('Auto')).toBeInTheDocument();
    expect(within(volumeRow).getByRole('checkbox')).toBeChecked();

    const heldRow = screen
      .getAllByTestId('scope-resource')
      .find((row) => row.textContent.includes('legacy-1'));
    expect(within(heldRow).getByText('In e-Customs')).toBeInTheDocument();
    expect(within(heldRow).getByRole('checkbox')).toBeDisabled();
    expect(within(heldRow).getByRole('checkbox')).not.toBeChecked();

    const selected = screen.getByTestId('scope-selected');
    expect(within(selected).getByText(/3 resources/)).toBeInTheDocument();
    expect(within(selected).queryByText('legacy-1')).not.toBeInTheDocument();

    // Taken out by hand, the volume stays out.
    await userEvent.click(
      within(selected).getByRole('button', { name: 'Remove db-1-data' }),
    );
    expect(within(selected).getByText(/2 resources/)).toBeInTheDocument();
    expect(within(volumeRow).getByRole('checkbox')).not.toBeChecked();
  });

  it('walks the steps and creates what the manifest shows', async () => {
    renderPage();
    expect(continueButton()).toBeDisabled();
    await fillScope();
    expect(stepIndicator()).toHaveTextContent('Step 1 of 4 — Scope');
    await userEvent.click(continueButton());

    // Components: the volume joins its machine's side, not one of its own.
    expect(await screen.findAllByTestId('draft-component')).toHaveLength(3);
    expect(screen.getByDisplayValue('db volumes')).toBeInTheDocument();
    expect(infosystemsDiscover).toHaveBeenCalledWith({
      body: {
        customer: 'org-1',
        project: 'p-1',
        resources: ['r-api', 'r-db', 'r-vol'],
      },
    });
    expect(stepIndicator()).toHaveTextContent(
      'Step 2 of 4 — Components and roles',
    );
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
    ).toEqual(['apiApplication', 'dbDatabase+ 1 volume']);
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
    expect(stepIndicator()).toHaveTextContent('Step 2 of 4');
    expect(screen.getByDisplayValue('db volumes')).toBeInTheDocument();
    await userEvent.click(continueButton());
    await userEvent.click(continueButton());

    await userEvent.click(
      screen.getByRole('button', { name: 'Create infosystem' }),
    );
    await waitFor(() =>
      expect(useRouter().stateService.go).toHaveBeenCalledWith(
        'infosystem.components',
        { infosystem_uuid: 'is-new' },
      ),
    );
    expect(infosystemsCreate).toHaveBeenCalledWith({
      body: {
        name: 'E-services',
        customer: 'org-1',
        project: 'p-1',
        state: 'draft',
      },
    });
    expect(infosystemComponentsCreate).toHaveBeenCalledTimes(3);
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
    expect(infosystemsPartialUpdate).toHaveBeenLastCalledWith({
      path: { uuid: 'is-new' },
      body: { state: 'active' },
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
      screen.getByRole('button', { name: /api → db : 5432/ }),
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

  it('saves what is filled in as a draft', async () => {
    renderPage();
    await fillScope();
    await userEvent.click(
      screen.getByRole('button', { name: 'Save as draft' }),
    );
    await waitFor(() => expect(useNotify().showSuccess).toHaveBeenCalled());
    expect(infosystemsCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({ name: 'E-services', state: 'draft' }),
    });
    expect(infosystemsPartialUpdate).not.toHaveBeenCalled();
    expect(useRouter().stateService.go).not.toHaveBeenCalled();

    // Saved again: updated, not created a second time.
    await userEvent.click(
      screen.getByRole('button', { name: 'Save as draft' }),
    );
    await waitFor(() =>
      expect(infosystemsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'is-new' },
        body: { name: 'E-services', project: 'p-1', state: 'draft' },
      }),
    );
    expect(infosystemsCreate).toHaveBeenCalledTimes(1);
  });

  it('reports what failed, keeps the draft, and retries only that', async () => {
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
      screen.getByRole('button', { name: 'Create infosystem' }),
    );

    expect(
      await screen.findByText(
        'Some parts were not saved. The infosystem is kept as a draft: fix what failed and try again.',
      ),
    ).toBeInTheDocument();
    const results = screen.getByTestId('save-results');
    expect(results).toHaveTextContent('Component: db');
    expect(results).toHaveTextContent('Name is taken.');
    expect(results).toHaveTextContent(
      'Not saved: one of its components is missing.',
    );
    expect(useRouter().stateService.go).not.toHaveBeenCalled();
    expect(infosystemsPartialUpdate).not.toHaveBeenCalledWith(
      expect.objectContaining({ body: { state: 'active' } }),
    );
    expect(infosystemDependenciesCreate).not.toHaveBeenCalled();

    // Fixed: only the missing parts are created.
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemComponentsCreate).mockClear();
    await userEvent.click(
      screen.getByRole('button', { name: 'Create infosystem' }),
    );
    await waitFor(() =>
      expect(useRouter().stateService.go).toHaveBeenCalledWith(
        'infosystem.components',
        { infosystem_uuid: 'is-new' },
      ),
    );
    expect(infosystemsCreate).toHaveBeenCalledTimes(1);
    expect(infosystemComponentsCreate).toHaveBeenCalledTimes(1);
    expect(infosystemComponentsCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({ name: 'db' }),
    });
    expect(infosystemDependenciesCreate).toHaveBeenCalledTimes(1);
  });
  it('marks weak connections, their path, and the notices of detection', async () => {
    const via = { network: 'app-net', subnet: 'app-subnet' };
    vi.mocked(infosystemsDetectProposedDependencies).mockResolvedValue({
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
    vi.mocked(infosystemsDiscover).mockImplementation(({ body }) =>
      Promise.resolve({
        data: body.resources
          ? { ...discovery, containers: [container] }
          : { suggestions: [], held, containers: [container] },
      } as any),
    );
    renderPage();
    await fillScope();
    const row = (name: string) =>
      screen
        .getAllByTestId('scope-resource')
        .find((item) => item.textContent.startsWith(name));
    expect(row('api-1')).toHaveTextContent('in tenant registry-prod');

    await userEvent.click(within(row('registry-prod')).getByRole('checkbox'));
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
});
