import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsListUsersList } from 'waldur-js-client';

import { RoleEnum } from '@/permissions/enums';
import { renderWithProviders } from '@/test/harness';

import { ManagerHandOverHint } from './ManagerHandOverHint';

const proposal = { uuid: 'p1', call_single_proposal_manager: true };

describe('ManagerHandOverHint', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsListUsersList).mockReset();
    vi.mocked(proposalProposalsListUsersList).mockResolvedValue({
      data: [{ user_full_name: 'Alice Applicant' }],
    } as any);
  });

  it('names who hands the proposal over', async () => {
    renderWithProviders(
      <ManagerHandOverHint
        proposal={proposal}
        roleNames={[RoleEnum.PROPOSAL_MANAGER]}
      />,
    );
    expect(
      await screen.findByText(/Alice Applicant stays on the team/),
    ).toBeInTheDocument();
  });

  it('says an invitation takes effect once accepted', async () => {
    renderWithProviders(
      <ManagerHandOverHint
        proposal={proposal}
        roleNames={[RoleEnum.PROPOSAL_MEMBER, RoleEnum.PROPOSAL_MANAGER]}
        invited
      />,
    );
    expect(
      await screen.findByText(/Whoever accepts the invitation/),
    ).toBeInTheDocument();
  });

  it('still warns when the name cannot be read', () => {
    vi.mocked(proposalProposalsListUsersList).mockRejectedValue(new Error());
    renderWithProviders(
      <ManagerHandOverHint
        proposal={proposal}
        roleNames={[RoleEnum.PROPOSAL_MANAGER]}
      />,
    );
    expect(
      screen.getByText(/The current proposal manager stays on the team/),
    ).toBeInTheDocument();
  });

  it.each([
    ['another role', proposal, RoleEnum.PROPOSAL_ADMIN],
    ['a call with several managers', { uuid: 'p1' }, RoleEnum.PROPOSAL_MANAGER],
  ])('is quiet for %s', (_, scope, role) => {
    renderWithProviders(
      <ManagerHandOverHint proposal={scope} roleNames={[role]} />,
    );
    expect(
      screen.queryByText('This hands the proposal over'),
    ).not.toBeInTheDocument();
    expect(proposalProposalsListUsersList).not.toHaveBeenCalled();
  });
});
