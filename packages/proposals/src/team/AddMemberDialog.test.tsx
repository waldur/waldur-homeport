import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { proposalProposalsAddUser, usersList } from 'waldur-js-client';

import { AddMemberDialog } from './AddMemberDialog';

vi.mock('./ProposalExpiryHint', () => ({ ProposalExpiryHint: () => null }));

const role = (name: string, description: string, extra = {}) => ({
  name,
  description,
  content_type: 'proposal',
  is_active: true,
  ...extra,
});

const deploymentRoles = [
  role('PROPOSAL.MEMBER', 'Proposal member'),
  role('PROPOSAL.OLD', 'Retired role', { is_active: false }),
  role('CALL.MANAGER', 'Call manager', { content_type: 'call' }),
];

describe('AddMemberDialog', () => {
  it("offers the scope's active roles and grants the one picked", async () => {
    const user = userEvent.setup();
    vi.mocked(usersList).mockResolvedValue({
      data: [{ uuid: 'ada-uuid', full_name: 'Ada', username: 'ada' }],
      response: new Response(null, { headers: { 'x-result-count': '1' } }),
    } as any);
    vi.mocked(proposalProposalsAddUser).mockResolvedValueOnce({} as any);
    renderWithProviders(
      <AddMemberDialog
        scope={{ uuid: 'proposal-uuid' }}
        roleTypes={['proposal']}
        deploymentRoles={deploymentRoles}
        refetch={vi.fn()}
      />,
    );
    const [people, roles] = screen.getAllByRole('combobox');
    await user.type(people, 'ada');
    await user.click(await screen.findByText('@ada'));
    await user.click(roles);
    expect(screen.queryByText('Retired role')).not.toBeInTheDocument();
    expect(screen.queryByText('Call manager')).not.toBeInTheDocument();
    await user.click(screen.getByText('Proposal member'));
    await user.click(screen.getByRole('button', { name: 'Add role' }));
    await waitFor(() =>
      expect(proposalProposalsAddUser).toHaveBeenCalledWith({
        path: { uuid: 'proposal-uuid' },
        body: { user: 'ada-uuid', role: 'PROPOSAL.MEMBER' },
      }),
    );
  });
});
