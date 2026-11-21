import { screen } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemsRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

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
    vi.mocked(infosystemsRetrieve).mockResolvedValue({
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
    expect(screen.getByText('Tax Board')).toBeInTheDocument();
    expect(screen.getByText('Filing')).toBeInTheDocument();
    expect(screen.getByText(/External reference: RIHA-42/)).toBeInTheDocument();
    expect(infosystemsRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
    });
  });

  it('offers a retry when the infosystem cannot be read', async () => {
    vi.mocked(infosystemsRetrieve).mockRejectedValue({ status: 500 });
    renderWithProviders(<InfosystemContainer infosystemLoaded={undefined} />);
    expect(
      await screen.findByRole('button', { name: /reload|retry/i }),
    ).toBeInTheDocument();
  });
});
