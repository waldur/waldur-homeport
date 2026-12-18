import { screen, waitFor } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemEnvironmentsRetrieve } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { InfosystemContainer } from './InfosystemContainer';

// The hero renders into the layout's slot; here, in place.
vi.mock('@/navigation/slots', () => ({
  LayoutSlot: ({ children }) => <>{children}</>,
}));

// The breadcrumbs read the organization list permission from the store.
vi.mock('@/navigation/header/breadcrumb/utils', () => ({
  usePresetBreadcrumbItems: () => ({
    getOrganizationsBreadcrumbItem: () => ({ key: 'organizations' }),
    getOrganizationBreadcrumbItem: () => ({ key: 'organization' }),
  }),
}));

// What GET /api/infosystems/<uuid>/ returns: the organization and project as
// uuids, their names alongside.
const INFOSYSTEM = {
  url: 'https://example.com/api/infosystems/is-1/',
  uuid: 'is-1',
  name: 'e-Tax',
  description: 'Tax filing',
  customer: 'org-1',
  customer_name: 'Tax Board',
  project: 'prj-1',
  project_name: 'Filing',
  external_ref: 'RIHA-42',
  state: 'active',
  components_count: 3,
  created: '2026-11-01T10:00:00Z',
  modified: '2026-11-02T10:00:00Z',
};

describe('InfosystemContainer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'infosystem.dashboard' },
      params: { infosystem_uuid: 'is-1' },
    } as any);
  });

  // A direct visit: nothing in the cache, and UIView hands the resolve's
  // (empty) result in as a prop, which must not stand in for the infosystem.
  it('loads the infosystem itself on a cold cache', async () => {
    vi.mocked(infosystemEnvironmentsRetrieve).mockResolvedValue({
      data: INFOSYSTEM,
    } as any);
    // The crash: a resolve named "infosystem" arrived as undefined and
    // replaced the loaded one.
    renderWithProviders(
      <InfosystemContainer
        infosystem={undefined}
        infosystemLoaded={undefined}
      />,
    );
    expect(await screen.findByText('e-Tax')).toBeInTheDocument();
    expect(screen.getByText(/External reference: RIHA-42/)).toBeInTheDocument();
    expect(screen.getByText('Tax filing')).toBeInTheDocument();
    expect(infosystemEnvironmentsRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
    });
  });

  describe('header subline', () => {
    it('names the project, not the organization the breadcrumb shows', async () => {
      vi.mocked(infosystemEnvironmentsRetrieve).mockResolvedValue({
        data: INFOSYSTEM,
      } as any);
      renderWithProviders(<InfosystemContainer infosystemLoaded={undefined} />);
      expect(await screen.findByText('e-Tax')).toBeInTheDocument();
      expect(screen.getByText('Project:')).toBeInTheDocument();
      expect(screen.getByText('Filing')).toBeInTheDocument();
      // The organization is the breadcrumb's; the header does not repeat it.
      expect(screen.queryByText('Tax Board')).not.toBeInTheDocument();
      expect(screen.queryByText('Whole organization')).not.toBeInTheDocument();
    });

    it('says "Whole organization" for an infosystem without a project', async () => {
      vi.mocked(infosystemEnvironmentsRetrieve).mockResolvedValue({
        data: { ...INFOSYSTEM, project: null, project_name: null },
      } as any);
      renderWithProviders(<InfosystemContainer infosystemLoaded={undefined} />);
      expect(await screen.findByText('Whole organization')).toBeInTheDocument();
      expect(screen.queryByText('Project:')).not.toBeInTheDocument();
      expect(screen.queryByText('Tax Board')).not.toBeInTheDocument();
    });
  });

  it('leaves the header out of a full-page flow under the workspace', async () => {
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: {
        name: 'infosystem.plan-new',
        data: { skipHero: true, breadcrumb: () => 'Plan a change' },
      },
      params: { infosystem_uuid: 'is-1' },
    } as any);
    vi.mocked(infosystemEnvironmentsRetrieve).mockResolvedValue({
      data: INFOSYSTEM,
    } as any);
    renderWithProviders(<InfosystemContainer infosystemLoaded={undefined} />);
    await waitFor(() =>
      expect(infosystemEnvironmentsRetrieve).toHaveBeenCalled(),
    );
    await waitFor(() =>
      expect(screen.queryByText('Filing')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/External reference/)).not.toBeInTheDocument();
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
  });

  it('offers a retry when the infosystem cannot be read', async () => {
    vi.mocked(infosystemEnvironmentsRetrieve).mockRejectedValue({
      status: 500,
    });
    renderWithProviders(<InfosystemContainer infosystemLoaded={undefined} />);
    expect(
      await screen.findByRole('button', { name: /reload|retry/i }),
    ).toBeInTheDocument();
  });

  describe('write controls', () => {
    let roles;
    beforeEach(() => {
      roles = ENV.roles;
      ENV.roles = [
        {
          name: 'CUSTOMER.OWNER',
          permissions: [
            PermissionEnum.UPDATE_INFOSYSTEM,
            PermissionEnum.DELETE_INFOSYSTEM,
          ],
        },
        { name: 'PROJECT.ADMIN', permissions: [] },
      ] as any;
      vi.mocked(infosystemEnvironmentsRetrieve).mockResolvedValue({
        data: INFOSYSTEM,
      } as any);
    });
    afterEach(() => {
      ENV.roles = roles;
      vi.mocked(useUser).mockReturnValue({} as any);
    });

    it('shows a project member the infosystem without its actions', async () => {
      vi.mocked(useUser).mockReturnValue({
        is_staff: false,
        permissions: [
          {
            role_name: 'PROJECT.ADMIN',
            scope_type: 'project',
            scope_uuid: 'prj-1',
            customer_uuid: 'org-1',
          },
        ],
      } as any);
      renderWithProviders(<InfosystemContainer infosystemLoaded={undefined} />);
      expect(await screen.findByText('e-Tax')).toBeInTheDocument();
      expect(screen.queryByTestId('actions-toggle')).not.toBeInTheDocument();
      // A reader has no Edit view, as a project's reader has none.
      expect(
        screen.queryByRole('navigation', { name: 'Infosystem views' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Edit')).not.toBeInTheDocument();
    });

    // Edit holds the changes and the deletion, the Components tab the
    // discovery: the header has no actions of its own.
    it('gives an owner of the organization no actions in the header', async () => {
      vi.mocked(useUser).mockReturnValue({
        is_staff: false,
        permissions: [
          {
            role_name: 'CUSTOMER.OWNER',
            scope_type: 'customer',
            scope_uuid: 'org-1',
            customer_uuid: 'org-1',
          },
        ],
      } as any);
      renderWithProviders(<InfosystemContainer infosystemLoaded={undefined} />);
      expect(await screen.findByText('e-Tax')).toBeInTheDocument();
      expect(screen.queryByTestId('actions-toggle')).not.toBeInTheDocument();
      expect(
        screen.getByRole('navigation', { name: 'Infosystem views' }),
      ).toBeInTheDocument();
    });

    describe('View / Edit switch', () => {
      beforeEach(() => {
        vi.mocked(useUser).mockReturnValue({
          is_staff: false,
          permissions: [
            {
              role_name: 'CUSTOMER.OWNER',
              scope_type: 'customer',
              scope_uuid: 'org-1',
              customer_uuid: 'org-1',
            },
          ],
        } as any);
      });

      const activeView = () =>
        screen
          .getAllByRole('link')
          .find((link) => link.getAttribute('aria-current') === 'page')
          ?.textContent;

      it('opens on View on every page of the workspace', async () => {
        vi.mocked(useCurrentStateAndParams).mockReturnValue({
          state: { name: 'infosystem.resilience' },
          params: { infosystem_uuid: 'is-1' },
        } as any);
        renderWithProviders(
          <InfosystemContainer infosystemLoaded={undefined} />,
        );
        expect(await screen.findByText('View')).toBeInTheDocument();
        expect(screen.getByText('Edit')).toBeInTheDocument();
        expect(activeView()).toBe('View');
      });

      // The Manage tab's URL, manage/, is the Edit view now.
      it('marks Edit on the old manage page', async () => {
        vi.mocked(useCurrentStateAndParams).mockReturnValue({
          state: { name: 'infosystem.manage' },
          params: { infosystem_uuid: 'is-1' },
        } as any);
        renderWithProviders(
          <InfosystemContainer infosystemLoaded={undefined} />,
        );
        expect(await screen.findByText('Edit')).toBeInTheDocument();
        expect(activeView()).toBe('Edit');
        // The header stays on Edit, as the project's does.
        expect(screen.getByText('e-Tax')).toBeInTheDocument();
      });
    });
  });
});
