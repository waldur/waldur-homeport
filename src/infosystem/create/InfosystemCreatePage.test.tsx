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
});
