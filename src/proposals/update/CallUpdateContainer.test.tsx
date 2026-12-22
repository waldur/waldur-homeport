import { act, screen, waitFor } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsRetrieve } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { useQuickShortcuts } from '@/navigation/useQuickShortcuts';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { CallUpdateContainer } from './CallUpdateContainer';

vi.mock('@/navigation/context', () => ({
  useBreadcrumbs: vi.fn(),
  usePageHero: vi.fn(),
}));
vi.mock('@/navigation/title', () => ({ useTitle: vi.fn() }));
const tabsSeen = vi.hoisted(() => ({ current: [] as any[] }));
const openTab = vi.hoisted(() => ({ key: undefined as string | undefined }));

// Whichever tab is open gets the read-only flag the page computed.
vi.mock('@/navigation/usePageTabsTransmitter', () => ({
  usePageTabsTransmitter: (tabs: any[]) => {
    tabsSeen.current = tabs;
    return {
      tabSpec: {
        key: openTab.key,
        component: ({ isReadOnly }: { isReadOnly: boolean }) => (
          <div data-testid="call-edit-tab">
            {isReadOnly ? 'read-only' : 'editable'}
          </div>
        ),
      },
    };
  },
}));
vi.mock('@/navigation/useQuickShortcuts', () => ({
  useQuickShortcuts: vi.fn(() => ({ apps: [], links: [] })),
}));
vi.mock('@/error/AccessDeniedPage', () => ({
  AccessDeniedPage: () => <div>Access denied</div>,
}));
vi.mock('../utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../utils')>()),
  useCallBreadcrumbItems: () => [],
}));

const call = {
  uuid: 'call-uuid',
  manager_uuid: 'managing-org-uuid',
  customer_uuid: 'customer-uuid',
  state: 'active',
  rounds: [],
};

const onCall = (role_name: string) => ({
  role_name,
  scope_type: 'call',
  scope_uuid: 'call-uuid',
  customer_uuid: 'customer-uuid',
});

describe('CallUpdateContainer access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    openTab.key = undefined;
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      params: { call_uuid: 'call-uuid' },
      state: { name: 'protected-call.main' },
    } as any);
    vi.spyOn(ENV, 'roles', 'get').mockReturnValue([
      { name: 'CALL.ROUND_CLOSER', permissions: [PermissionEnum.CLOSE_ROUNDS] },
      { name: 'CALL.MANAGER', permissions: [PermissionEnum.UPDATE_CALL] },
      { name: 'CALL.REVIEWER', permissions: [] },
    ] as any);
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: call,
    } as any);
  });

  // The rounds and their lifecycle actions live on this page.
  it('opens the page read-only to a role carrying CALL.CLOSE_ROUNDS alone', async () => {
    vi.mocked(useUser).mockReturnValue({
      permissions: [onCall('CALL.ROUND_CLOSER')],
    } as any);
    renderWithProviders(<CallUpdateContainer />);
    expect(await screen.findByTestId('call-edit-tab')).toHaveTextContent(
      'read-only',
    );
    // The expert contracts are read with CALL.UPDATE only.
    expect(tabsSeen.current.map((tab) => tab.key)).not.toContain(
      'expert-contracts',
    );
  });

  it('opens the page editable to a call manager', async () => {
    vi.mocked(useUser).mockReturnValue({
      permissions: [onCall('CALL.MANAGER')],
    } as any);
    renderWithProviders(<CallUpdateContainer />);
    expect(await screen.findByTestId('call-edit-tab')).toHaveTextContent(
      'editable',
    );
  });

  it('keeps a reviewer out', async () => {
    vi.mocked(useUser).mockReturnValue({
      permissions: [onCall('CALL.REVIEWER')],
    } as any);
    renderWithProviders(<CallUpdateContainer />);
    expect(await screen.findByText('Access denied')).toBeInTheDocument();
    expect(screen.queryByTestId('call-edit-tab')).not.toBeInTheDocument();
  });

  it('shows the calendar only to those who may read it', async () => {
    // CALL.CLOSE_ROUNDS opens the page, but not CALL.UPDATE: the backend
    // answers its calendar 404, so there is no tab to open.
    vi.mocked(useUser).mockReturnValue({
      permissions: [onCall('CALL.ROUND_CLOSER')],
    } as any);
    renderWithProviders(<CallUpdateContainer />);
    await screen.findByTestId('call-edit-tab');
    expect(tabsSeen.current.map(({ key }) => key)).not.toContain('calendar');
  });

  it('groups the tabs by what they configure', async () => {
    vi.mocked(useUser).mockReturnValue({
      is_staff: true,
      permissions: [],
    } as any);
    renderWithProviders(<CallUpdateContainer />);
    await screen.findByTestId('call-edit-tab');
    // A parent tab lists its sub-tabs; destructured, as the tab spec names
    // them like a DOM node's.
    const layout = tabsSeen.current.map(({ key, children: sub = [] }) => [
      key,
      sub.map((child) => child.key),
    ]);
    expect(layout).toEqual([
      ['call', ['general', 'general-config', 'documents']],
      ['rounds', []],
      ['calendar', []],
      [
        'application',
        [
          'application-form',
          'proposal-fields',
          'applicant-eligibility',
          'applicant-visibility',
          'resource-templates',
        ],
      ],
      ['offerings', []],
      [
        'workflow',
        [
          'steps-settings',
          'evaluator-roles',
          'panels',
          'coi-settings',
          'reviewer-eligibility',
          'matching',
        ],
      ],
      ['allocation', ['allocation-settings', 'role_mapping']],
      ['team', []],
      ['expert-contracts', []],
    ]);
  });
});

describe('CallUpdateContainer Call designer notice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      params: { call_uuid: 'call-uuid' },
      state: { name: 'protected-call.main' },
    } as any);
    vi.mocked(useUser).mockReturnValue({
      is_staff: true,
      permissions: [],
    } as any);
    vi.mocked(useQuickShortcuts).mockReturnValue({
      apps: [
        {
          key: 'call-designer',
          title: 'Call designer',
          description: '',
          href: '/call-designer/',
        },
      ],
      links: [],
    });
  });

  const openCall = async (
    tab: string,
    fields: Record<string, unknown> = {},
  ) => {
    openTab.key = tab;
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: { ...call, has_proposals: false, ...fields },
    } as any);
    renderWithProviders(<CallUpdateContainer />);
    await screen.findByTestId('call-edit-tab');
  };

  it('offers to start a form on the tab with the form picker', async () => {
    await openCall('application-form', { compliance_checklist: null });
    expect(
      screen.getByRole('link', { name: /Start in Call designer/ }),
    ).toBeTruthy();
  });

  it('says nothing of a missing form on the other application tabs', async () => {
    await openCall('applicant-eligibility', { compliance_checklist: null });
    expect(screen.queryByRole('link', { name: /Call designer/ })).toBeNull();
  });

  it('links to the form from every application tab', async () => {
    await openCall('applicant-eligibility', {
      compliance_checklist: 'form-uuid',
    });
    expect(
      screen.getByRole('link', { name: /Edit in Call designer/ }),
    ).toBeTruthy();
  });
});

describe('CallUpdateContainer back/forward cache', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      params: { call_uuid: 'call-uuid' },
      state: { name: 'protected-call.main' },
    } as any);
    vi.mocked(useUser).mockReturnValue({
      is_staff: true,
      permissions: [],
    } as any);
    vi.mocked(proposalProtectedCallsRetrieve).mockResolvedValue({
      data: call,
    } as any);
  });

  const showPage = (persisted: boolean) =>
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));
    });

  it('reloads the call when the page comes back from the cache', async () => {
    renderWithProviders(<CallUpdateContainer />);
    await screen.findByTestId('call-edit-tab');
    expect(proposalProtectedCallsRetrieve).toHaveBeenCalledTimes(1);

    showPage(false);
    expect(proposalProtectedCallsRetrieve).toHaveBeenCalledTimes(1);

    showPage(true);
    await waitFor(() =>
      expect(proposalProtectedCallsRetrieve).toHaveBeenCalledTimes(2),
    );
  });
});
