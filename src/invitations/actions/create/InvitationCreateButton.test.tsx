import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ActionsMenu } from '@/table/ActionsDropdown';
import { renderWithProviders } from '@/test/harness';

import { InvitationCreateButton } from './InvitationCreateButton';

const { invitation } = vi.hoisted(() => ({
  invitation: { callback: vi.fn(), canInvite: true, loadingProjects: false },
}));

vi.mock('../useCreateInvitation', () => ({
  useCreateInvitation: () => invitation,
}));

const openMenu = async () => {
  renderWithProviders(
    <ActionsMenu toggle="add">
      <InvitationCreateButton roleTypes={['call']} />
    </ActionsMenu>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  return screen.getByRole('menuitem', { name: 'Invite by mail' });
};

describe('InvitationCreateButton', () => {
  beforeEach(() => {
    invitation.callback.mockClear();
    Object.assign(invitation, { canInvite: true, loadingProjects: false });
  });

  it('opens the invite dialog', async () => {
    await userEvent.click(await openMenu());
    expect(invitation.callback).toHaveBeenCalledTimes(1);
  });

  it('waits for the projects, and says so', async () => {
    invitation.loadingProjects = true;
    const item = await openMenu();
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription('Loading projects');
  });

  it('says who may invite, also while the projects load', async () => {
    Object.assign(invitation, { canInvite: false, loadingProjects: true });
    const item = await openMenu();
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).not.toHaveAccessibleDescription('Loading projects');
    expect(item).toHaveAccessibleDescription();
  });
});
