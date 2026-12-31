import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RoleEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import * as workspaceHooks from '@/workspace/hooks';

import { TeamSection } from './TeamSection';

const { fetchCount, dropdownProps, usersListProps } = vi.hoisted(() => ({
  fetchCount: { value: 0 },
  dropdownProps: { value: null as any },
  usersListProps: { value: null as any },
}));

// Like useTableQuery, run onFetch from an effect keyed on the callback: an
// unstable callback then fires on every render. The first call is the first
// fetch, later ones are refetches.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: (options) => {
    useEffect(() => {
      options.onFetch?.([], 0, fetchCount.value++ === 0);
    }, [options.onFetch]);
    return { fetch: vi.fn() };
  },
}));

vi.mock('./UsersList', () => ({
  UsersList: (props) => {
    usersListProps.value = props;
    return null;
  },
}));
vi.mock('./InvitationsList', () => ({
  InvitationsList: (props) => <div>canManage: {String(props.canManage)}</div>,
}));
vi.mock('./TeamDropdownActions', () => ({
  TeamDropdownActions: (props) => {
    dropdownProps.value = props;
    return null;
  },
}));
vi.mock('@/events/BaseEventsList', () => ({ BaseEventsList: () => null }));

const callTeam = {
  scope: { uuid: 'call-1', url: '/api/proposal-protected-calls/call-1/' },
  roleTypes: ['call', 'call_organizer'],
  roles: [
    RoleEnum.CALL_MANAGER,
    RoleEnum.CALL_PANEL_MEMBER,
    RoleEnum.CALL_REVIEWER,
  ],
} as any;

const viewer = { uuid: 'viewer', permissions: [] } as any;

describe('TeamSection', () => {
  beforeEach(() => {
    fetchCount.value = 0;
    dropdownProps.value = null;
  });
  afterEach(() => vi.restoreAllMocks());

  const renderSection = (props = {}) => {
    vi.mocked(workspaceHooks.useUser).mockReturnValue(viewer);
    return renderWithProviders(
      <TeamSection {...callTeam} title="Call team" {...props} />,
    );
  };

  it('re-reads who waits for an expert contract after a team change', () => {
    const { queryClient } = renderSection();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    dropdownProps.value.refetchUsers();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['CallExperts'] });
  });

  it('leaves the invitations of other scopes to their team permission', async () => {
    renderSection();
    await userEvent.click(screen.getByText('Invitations'));
    expect(screen.getByText('canManage: undefined')).toBeInTheDocument();
  });

  it("expands only a call reviewer's row, to show their reviewer profile", () => {
    renderSection({
      showReviewerProfiles: true,
    });
    expect(usersListProps.value.expandableRow).toBeDefined();
    const { isRowExpandable } = usersListProps.value;
    expect(isRowExpandable({ role_name: RoleEnum.CALL_REVIEWER })).toBe(true);
    expect(isRowExpandable({ role_name: RoleEnum.CALL_MANAGER })).toBe(false);
    expect(isRowExpandable({ role_name: RoleEnum.CALL_PANEL_MEMBER })).toBe(
      false,
    );
  });

  it('expands no row for a viewer not shown the reviewer profiles', () => {
    renderSection();
    expect(usersListProps.value.expandableRow).toBeUndefined();
  });
});
