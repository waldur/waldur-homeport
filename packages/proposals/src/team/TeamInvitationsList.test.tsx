import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { TeamInvitationsList } from './TeamInvitationsList';

const ROW = {
  uuid: 'invitation-1',
  email: 'invitee@example.com',
  state: 'pending',
  role_name: 'PROPOSAL.MEMBER',
  extra_invitation_text: 'Join us',
};

vi.mock('waldur-table/src/BaseTable', () => ({
  default: ({ columns, expandableRow: Row }) => (
    <>
      {columns.filter(Boolean).map((column) => (
        <div key={column.title}>{column.render({ row: ROW })}</div>
      ))}
      <Row row={ROW} />
    </>
  ),
}));

const renderList = (props = {}) =>
  render(
    <TeamInvitationsList
      table={{}}
      roles={[{ name: 'PROPOSAL.MEMBER', description: 'Proposal member' }]}
      canManageRow={() => true}
      mailFooter="Sent by the office"
      {...props}
    />,
  );

describe('TeamInvitationsList', () => {
  it('names the role as the deployment does', () => {
    renderList();
    expect(screen.getByText('Proposal member')).toBeInTheDocument();
  });

  it('leaves the role out on request', () => {
    renderList({ hideRole: true });
    expect(screen.queryByText('Proposal member')).not.toBeInTheDocument();
  });

  it('shows the link and the mail as it was sent', () => {
    renderList();
    expect(
      screen.getByText(`${location.origin}/invitation/invitation-1/`),
    ).toBeInTheDocument();
    expect(screen.getByText(/Join us/)).toHaveTextContent(/Sent by the office/);
  });
});
