import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemBindingsList,
  infosystemComponentsCreate,
  infosystemComponentsList,
  infosystemComponentsPartialUpdate,
  infosystemComponentsRetrieve,
  infosystemDependenciesCreate,
  infosystemDependenciesList,
  infosystemEnvironmentsPreviewSelector,
  marketplacePublicOfferingsList,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { ComponentEditDialog } from './ComponentEditDialog';
import { ComponentWizardDialog } from './ComponentWizardDialog';

const INFOSYSTEM = {
  uuid: 'is-1',
  name: 'E-services',
  customer: 'org-1',
  project: 'p-1',
  project_name: 'e-services',
} as any;

const component = (uuid: string, name: string, change = {}) => ({
  uuid,
  name,
  role: 'application',
  kind: 'bound',
  description: '',
  selector: { type: 'resource', name_glob: `${name}-*` },
  expected_min: null,
  expected_max: null,
  intended_plan: null,
  declared: {},
  live_bindings_count: 1,
  details_hidden: false,
  modified: '2026-01-01T00:00:00Z',
  ...change,
});

const API = component('c-api', 'api', { live_bindings_count: 2 });
const COMPONENTS = [
  API,
  component('c-db', 'db'),
  component('c-worker', 'worker'),
];

const resource = (name: string) => ({
  uuid: `r-${name}`,
  name,
  state: 'OK',
  project_name: 'e-services',
  offering_name: 'VMs',
  plan_name: 'Small',
});

const dependency = (uuid: string, from: string, to: string, port: number) => ({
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
});

const render = (element) =>
  renderWithProviders(<Provider store={store}>{element}</Provider>);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(infosystemComponentsList).mockResolvedValue(
    mockListResponse(COMPONENTS),
  );
  vi.mocked(marketplacePublicOfferingsList).mockResolvedValue(
    mockListResponse([]),
  );
  vi.mocked(infosystemEnvironmentsPreviewSelector).mockResolvedValue({
    data: {
      would_bind: [resource('kv-1')],
      kept: [],
      would_unbind: [],
      held_elsewhere: [
        {
          ...resource('kv-2'),
          component_uuid: 'c-old',
          component_name: 'old cache',
          environment_uuid: 'is-2',
          environment_name: 'Tickets',
        },
      ],
    },
  } as any);
});

const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries');

describe('Adding a component', () => {
  const next = () => userEvent.click(screen.getByTestId('wizard-submit-btn'));

  it('walks through the steps, previews the resources, and adds its connections', async () => {
    const refetch = vi.fn();
    vi.mocked(infosystemComponentsCreate).mockResolvedValue({
      data: component('c-new', 'cache'),
    } as any);
    vi.mocked(infosystemDependenciesCreate).mockResolvedValue({
      data: {},
    } as any);
    render(
      <ComponentWizardDialog resolve={{ infosystem: INFOSYSTEM, refetch }} />,
    );

    // Basics: a name is needed to go on.
    await userEvent.type(screen.getByLabelText(/^Name/), 'cache');
    await next();

    // Resources: the selector's resources are listed as they would be bound.
    await userEvent.type(
      await screen.findByLabelText('Resource name pattern'),
      'kv-*',
    );
    await waitFor(() =>
      expect(infosystemEnvironmentsPreviewSelector).toHaveBeenLastCalledWith({
        path: { uuid: 'is-1' },
        body: {
          selector: { type: 'resource', name_glob: 'kv-*' },
          component: undefined,
        },
      }),
    );
    const preview = await screen.findByTestId('selector-preview');
    expect(await within(preview).findByText('kv-1')).toBeInTheDocument();
    expect(within(preview).getByText('Will be bound')).toBeInTheDocument();
    expect(within(preview).getByText('Held elsewhere')).toBeInTheDocument();
    expect(
      within(preview).getByText('By old cache of Tickets'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('selector-preview-summary')).toHaveTextContent(
      '1 to bind · 1 held by other components',
    );
    await next();

    // Connections: optional, one added to the list.
    const picker = await screen.findByTestId('connection-picker');
    await waitFor(() =>
      expect(
        within(picker).getByRole('option', { name: 'db' }),
      ).toBeInTheDocument(),
    );
    await userEvent.selectOptions(
      within(picker).getByLabelText('Other component'),
      'c-db',
    );
    await userEvent.type(within(picker).getByLabelText('Port'), '6379');
    await userEvent.click(
      within(picker).getByRole('button', { name: 'Add to the list' }),
    );
    expect(
      screen.getByRole('button', { name: 'Remove the connection to db' }),
    ).toBeInTheDocument();
    await next();

    // Review, then the component and its connection are created.
    const review = await screen.findByTestId('component-review');
    expect(review).toHaveTextContent('cache');
    expect(review).toHaveTextContent('Name: kv-*');
    expect(review).toHaveTextContent('6379');
    await next();
    await waitFor(() =>
      expect(infosystemComponentsCreate).toHaveBeenCalledWith({
        body: expect.objectContaining({
          name: 'cache',
          environment: 'is-1',
          kind: 'bound',
          role: 'application',
          selector: { type: 'resource', name_glob: 'kv-*' },
        }),
      }),
    );
    await waitFor(() =>
      expect(infosystemDependenciesCreate).toHaveBeenCalledWith({
        body: {
          from_component: 'c-new',
          to_component: 'c-db',
          port: 6379,
          protocol: 'tcp',
          type: 'depends_on',
          criticality: 'hard',
          confirmed: true,
        },
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    // The Topology page shows the new connections.
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith(
        expect.objectContaining({
          queryKey: ['InfosystemDependencies', 'is-1'],
        }),
      ),
    );
  });

  it('lets the connections be skipped', async () => {
    vi.mocked(infosystemComponentsCreate).mockResolvedValue({
      data: component('c-new', 'cache'),
    } as any);
    render(<ComponentWizardDialog resolve={{ infosystem: INFOSYSTEM }} />);
    await userEvent.type(screen.getByLabelText(/^Name/), 'cache');
    await next();
    await screen.findByLabelText('Resource name pattern');
    await next();
    await screen.findByTestId('connection-picker');
    await next();
    expect(await screen.findByTestId('component-review')).toHaveTextContent(
      'None: they can be added later.',
    );
    await next();
    await waitFor(() => expect(infosystemComponentsCreate).toHaveBeenCalled());
    expect(infosystemDependenciesCreate).not.toHaveBeenCalled();
  });
});

describe('Editing a component', () => {
  beforeEach(() => {
    vi.mocked(infosystemComponentsRetrieve).mockResolvedValue({
      data: API,
    } as any);
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [
        dependency('d-1', 'api', 'db', 5432),
        dependency('d-2', 'worker', 'api', 8080),
        dependency('d-3', 'worker', 'db', 5432),
      ],
    } as any);
    vi.mocked(infosystemBindingsList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'b-1',
          component: 'c-api',
          resource_uuid: 'r-api-1',
          resource_name: 'api-1',
          scope_kind: '',
          scope_name: '',
          origin: 'selector',
          bound_at: '2026-01-01T00:00:00Z',
          unbound_at: null,
          is_live: true,
        },
      ]),
    );
  });

  const renderDialog = () =>
    render(
      <ComponentEditDialog
        resolve={{ infosystem: INFOSYSTEM, component: API as any }}
      />,
    );

  it('has a tab for the details, the resources and the connections, with counts', async () => {
    renderDialog();
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: /Resources/ })).toHaveTextContent(
      '2',
    );
    await waitFor(() =>
      expect(
        screen.getByRole('tab', { name: /Connections/ }),
      ).toHaveTextContent('2'),
    );
  });

  it('saves the details alone, and stays open', async () => {
    vi.mocked(infosystemComponentsPartialUpdate).mockResolvedValue({
      data: { ...API, name: 'api gateway' },
    } as any);
    renderDialog();
    const name = screen.getByLabelText(/^Name/);
    await userEvent.clear(name);
    await userEvent.type(name, 'api gateway');
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));
    await waitFor(() =>
      expect(infosystemComponentsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'c-api' },
        body: {
          name: 'api gateway',
          description: '',
          role: 'application',
          // The older backend gives none of these: the defaults go back.
          required_count: 1,
          critical: true,
          entry_point: null,
        },
      }),
    );
    expect(useModal().closeDialog).not.toHaveBeenCalled();
  });

  it('saves the required copies, criticality and entry point', async () => {
    vi.mocked(infosystemComponentsPartialUpdate).mockResolvedValue({
      data: API,
    } as any);
    render(
      <ComponentEditDialog
        resolve={{
          infosystem: INFOSYSTEM,
          component: {
            ...API,
            required_count: 1,
            critical: true,
            entry_point: null,
          } as any,
        }}
      />,
    );
    const copies = screen.getByLabelText(/^Required copies/);
    await userEvent.clear(copies);
    await userEvent.type(copies, '2');
    await userEvent.click(screen.getByLabelText(/Critical to the service/));
    await userEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save details' }));
    await waitFor(() =>
      expect(infosystemComponentsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'c-api' },
        body: {
          name: API.name,
          description: '',
          role: 'application',
          required_count: 2,
          critical: false,
          entry_point: true,
        },
      }),
    );
  });

  it('refuses fewer than one required copy', async () => {
    renderDialog();
    const copies = screen.getByLabelText(/^Required copies/);
    await userEvent.clear(copies);
    await userEvent.type(copies, '0');
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Save details' })).toBeDisabled();
  });

  it('lists the bindings and previews a selector change before it is saved', async () => {
    vi.mocked(infosystemEnvironmentsPreviewSelector).mockResolvedValue({
      data: {
        would_bind: [],
        kept: [resource('api-1')],
        would_unbind: [{ ...resource('api-old'), reason: 'no longer matches' }],
        held_elsewhere: [],
      },
    } as any);
    vi.mocked(infosystemComponentsPartialUpdate).mockResolvedValue({
      data: API,
    } as any);
    renderDialog();
    await userEvent.click(screen.getByRole('tab', { name: /Resources/ }));
    const bound = await screen.findByRole('region', {
      name: 'Bound resources',
    });
    expect(await within(bound).findByText('api-1')).toBeInTheDocument();
    const pattern = await screen.findByLabelText('Resource name pattern');
    await userEvent.clear(pattern);
    await userEvent.type(pattern, 'api-[[0-9]');
    await waitFor(() =>
      expect(infosystemEnvironmentsPreviewSelector).toHaveBeenLastCalledWith({
        path: { uuid: 'is-1' },
        body: {
          selector: { type: 'resource', name_glob: 'api-[0-9]' },
          component: 'c-api',
        },
      }),
    );
    const preview = await screen.findByTestId('selector-preview');
    expect(await within(preview).findByText('api-old')).toBeInTheDocument();
    expect(within(preview).getByText('Will be unbound')).toBeInTheDocument();
    expect(within(preview).getByText('Stays bound')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Save resources' }),
    );
    await waitFor(() =>
      expect(infosystemComponentsPartialUpdate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(infosystemComponentsPartialUpdate).mock
      .calls[0][0];
    expect(body).toEqual(
      expect.objectContaining({
        kind: 'bound',
        selector: { type: 'resource', name_glob: 'api-[0-9]' },
      }),
    );
    // The details are the Details tab's to save.
    expect(body).not.toHaveProperty('name');
    expect(body).not.toHaveProperty('role');
  });

  it('lists its connections both ways and adds one in place', async () => {
    vi.mocked(infosystemDependenciesCreate).mockResolvedValue({
      data: {},
    } as any);
    renderDialog();
    await userEvent.click(screen.getByRole('tab', { name: /Connections/ }));
    const table = await screen.findByRole('table');
    await waitFor(() =>
      expect(within(table).getAllByText('api')).toHaveLength(2),
    );
    // worker → db does not touch api: a header and two rows.
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    await userEvent.click(screen.getByRole('button', { name: 'Add outgoing' }));
    const editor = screen.getByTestId('dependency-editor');
    expect(within(editor).getByLabelText('Source')).toHaveValue('c-api');
    await userEvent.selectOptions(
      within(editor).getByLabelText('Target'),
      'c-worker',
    );
    await userEvent.click(
      within(editor).getByRole('button', { name: 'Save connection' }),
    );
    await waitFor(() =>
      expect(infosystemDependenciesCreate).toHaveBeenCalledWith({
        body: expect.objectContaining({
          from_component: 'c-api',
          to_component: 'c-worker',
        }),
      }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('dependency-editor')).toBeNull(),
    );
    expect(useModal().closeDialog).not.toHaveBeenCalled();
  });
});
