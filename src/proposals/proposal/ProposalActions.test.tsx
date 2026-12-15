import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { downloadFile } from '@/form/upload/FileDownloader';
import { PermissionEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ProposalActions } from './ProposalActions';

vi.mock('@/form/upload/FileDownloader', () => ({ downloadFile: vi.fn() }));

const call = {
  uuid: 'call-uuid',
  manager_uuid: 'managing-org-uuid',
  customer_uuid: 'customer-uuid',
} as any;

const proposal = { uuid: 'proposal-uuid', state: 'submitted' } as any;
// What the menu holds whatever the call allows.
const own = ['Preview as…', 'Download PDF'];

const signInAs = (user: object) =>
  vi.mocked(useUser).mockReturnValue(user as any);

const withRole = (role_name: string) => ({
  permissions: [
    {
      role_name,
      scope_type: 'call',
      scope_uuid: 'call-uuid',
      customer_uuid: 'customer-uuid',
    },
  ],
});

const entries = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Actions' }));
  return (await screen.findAllByRole('menuitem')).map(
    (item) => item.textContent,
  );
};

describe('ProposalActions', () => {
  beforeEach(() => {
    vi.spyOn(ENV, 'roles', 'get').mockReturnValue([
      { name: 'CALL.ROUND_CLOSER', permissions: [PermissionEnum.CLOSE_ROUNDS] },
      { name: 'CALL.MANAGER', permissions: [PermissionEnum.UPDATE_CALL] },
      { name: 'CALL.REVIEWER', permissions: [] },
    ] as any);
  });

  it.each([
    ['a call manager', withRole('CALL.MANAGER')],
    ['support', { is_support: true, permissions: [] }],
  ])('leads %s to every page of the call', async (_, user) => {
    signInAs(user);
    renderWithProviders(<ProposalActions proposal={proposal} call={call} />);
    expect(await entries()).toEqual([
      'Manage call',
      'Validation',
      'Edit call',
      ...own,
    ]);
  });

  it('leads a round closer to the Edit page only', async () => {
    signInAs(withRole('CALL.ROUND_CLOSER'));
    renderWithProviders(<ProposalActions proposal={proposal} call={call} />);
    expect(await entries()).toEqual(['Edit call', ...own]);
  });

  it.each([
    ['a reviewer', 'CALL.REVIEWER', call],
    ['anyone until the call loads', 'CALL.MANAGER', undefined],
  ])('leads %s to no page of the call', async (_, role, loaded) => {
    signInAs(withRole(role));
    renderWithProviders(<ProposalActions proposal={proposal} call={loaded} />);
    expect(await entries()).toEqual(own);
  });

  it('shows on the toggle that the PDF is being prepared, and downloads it once', async () => {
    signInAs({ permissions: [] });
    let finish: () => void;
    vi.mocked(downloadFile).mockReturnValue(
      new Promise<void>((resolve) => (finish = resolve)),
    );
    renderWithProviders(<ProposalActions proposal={proposal} call={call} />);
    const toggle = screen.getByRole('button', { name: 'Actions' });
    await userEvent.click(toggle);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Download PDF' }),
    );
    expect(screen.getByTestId('CircleNotchIcon')).toBeInTheDocument();

    // Reopened while preparing: the menu remounts the item.
    await userEvent.click(toggle);
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Download PDF' }),
    );
    expect(downloadFile).toHaveBeenCalledTimes(1);

    finish();
    await vi.waitFor(() =>
      expect(screen.queryByTestId('CircleNotchIcon')).toBeNull(),
    );
  });
});
