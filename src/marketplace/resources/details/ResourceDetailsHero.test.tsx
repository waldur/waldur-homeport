import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ResourceDetailsHero } from './ResourceDetailsHero';

const offering = {
  uuid: 'offering-uuid',
  name: 'Offering',
  state: 'Active',
  components: [],
  plans: [],
  plugin_options: {},
};

const baseResource = {
  uuid: 'resource-uuid',
  name: 'Resource',
  state: 'OK',
  backend_id: 'backend-id',
  offering_type: 'Marketplace.SiteAgent',
  offering_uuid: 'offering-uuid',
  provider_uuid: 'provider-uuid',
  customer_uuid: 'consumer-uuid',
  project_uuid: 'project-uuid',
  is_usage_based: true,
  limits: {},
  current_usages: {},
};

const conflictingDates = {
  end_date: '2030-06-01',
  resource_effective_end_date: '2030-01-01',
};

// Every consumer endpoint keyed by the resource; none may be used here.
const consumerCalls = () =>
  Object.entries(sdk)
    .filter(
      ([name, fn]) =>
        name.startsWith('marketplaceResources') &&
        vi.isMockFunction(fn) &&
        fn.mock.calls.length > 0,
    )
    .map(([name]) => name);

const renderHero = (resource, providerView = true, team = undefined) =>
  renderWithProviders(
    <ResourceDetailsHero
      resource={resource as any}
      scope={undefined}
      offering={offering as any}
      components={[]}
      refetch={vi.fn()}
      isLoading={false}
      providerView={providerView}
      team={team}
    />,
  );

const openActions = async (user) => {
  await user.click(screen.getByRole('button', { name: /actions/i }));
};

describe('ResourceDetailsHero in the provider workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({
      uuid: 'user-uuid',
      is_staff: true,
      permissions: [],
    } as any);
    vi.mocked(sdk.marketplaceProviderResourcesPull).mockResolvedValue(
      {} as any,
    );
    vi.mocked(sdk.marketplaceProviderResourcesRestore).mockResolvedValue(
      {} as any,
    );
  });

  it('pulls the resource through the provider endpoint', async () => {
    const user = userEvent.setup();
    renderHero(baseResource);
    await openActions(user);

    await user.click(await screen.findByText('Synchronize'));

    await waitFor(() =>
      expect(sdk.marketplaceProviderResourcesPull).toHaveBeenCalledWith({
        path: { uuid: 'resource-uuid' },
      }),
    );
    expect(consumerCalls()).toEqual([]);
  });

  it('hands the provider view to the usage dialog', async () => {
    const user = userEvent.setup();
    renderHero(baseResource);
    await openActions(user);

    await user.click(await screen.findByText('Show usage'));

    const { openDialog } = vi.mocked(useModal)();
    expect(openDialog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        resolve: expect.objectContaining({ providerView: true }),
      }),
    );
    expect(consumerCalls()).toEqual([]);
  });

  it('restores the resource through the provider endpoint', async () => {
    const user = userEvent.setup();
    renderHero({
      ...baseResource,
      state: 'Terminated',
      offering_plugin_options: { can_restore_resource: true },
    });
    await openActions(user);

    await user.click(await screen.findByText('Restore resource'));

    await waitFor(() =>
      expect(sdk.marketplaceProviderResourcesRestore).toHaveBeenCalled(),
    );
    expect(consumerCalls()).toEqual([]);
  });

  it('warns of a date conflict on a live resource', () => {
    renderHero({ ...baseResource, ...conflictingDates });

    expect(screen.getByText(/Date conflict/)).toBeInTheDocument();
  });

  it.each(['Terminated', 'Terminating'])(
    'shows no date conflict when %s',
    (state) => {
      renderHero({ ...baseResource, ...conflictingDates, state });

      expect(screen.queryByText(/Date conflict/)).not.toBeInTheDocument();
    },
  );

  it('does not offer the details popup on the details page', async () => {
    const user = userEvent.setup();
    renderHero(baseResource);
    await openActions(user);

    await screen.findByText('Synchronize');
    expect(screen.queryByText('View details')).toBeNull();
  });
});

describe('ResourceDetailsHero access and refresh', () => {
  const accessible = {
    ...baseResource,
    endpoints: [{ name: 'Web UI', url: 'https://app.example' }],
  };

  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'user-uuid',
      is_staff: true,
      permissions: [],
    } as any);
  });

  it('offers access as the main action when the resource has an endpoint', () => {
    renderHero(accessible);

    expect(
      screen.getByRole('button', { name: 'Access resource' }),
    ).toBeInTheDocument();
  });

  it('shows the team it is given in the resource card', () => {
    renderHero(
      { ...baseResource, category_title: 'HPC' },
      false,
      <span>Team: JS SJ</span>,
    );

    expect(screen.getByText('Team: JS SJ')).toBeInTheDocument();
  });

  it('refreshes from an icon button', () => {
    renderHero(baseResource);

    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });

  it('offers no access without an endpoint', () => {
    renderHero(baseResource);

    expect(
      screen.queryByRole('button', { name: 'Access resource' }),
    ).toBeNull();
  });

  it('keeps access but no other actions for a ResourceProject-only viewer', () => {
    vi.mocked(useUser).mockReturnValue({
      uuid: 'user-uuid',
      permissions: [{ scope_type: 'resource_project', scope_uuid: 'rp-uuid' }],
    } as any);
    renderHero(accessible, false);

    expect(
      screen.getByRole('button', { name: 'Access resource' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^actions$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Refresh' })).toBeNull();
  });
});
