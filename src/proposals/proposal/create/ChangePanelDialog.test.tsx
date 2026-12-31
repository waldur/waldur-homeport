import { useQuery } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsSetPanel,
  proposalProtectedCallsPanelsList,
  proposalPublicCallsRetrieve,
} from 'waldur-js-client';

import { proposalContributionsKey } from '@/proposals/proposal/contributions/queries';
import { PROPOSAL_ROLE_CANDIDATES_KEY } from '@/proposals/proposal-roles/queries';
import { proposalWorkflowStatesKey } from '@/proposals/workflow/queries';
import { renderWithProviders } from '@/test/harness';

import { ChangePanelDialog } from './ChangePanelDialog';

const proposal = { uuid: 'proposal-uuid', call_uuid: 'call-uuid' } as any;

const readCandidates = vi.fn(() => Promise.resolve([]));
const readStates = vi.fn(() => Promise.resolve([]));
const readContributions = vi.fn(() => Promise.resolve([]));

/** What the page behind the dialog has read already. */
const Page = () => {
  useQuery({
    queryKey: [PROPOSAL_ROLE_CANDIDATES_KEY, proposal.uuid, 'chair-role'],
    queryFn: readCandidates,
  });
  useQuery({
    queryKey: proposalWorkflowStatesKey(proposal.uuid),
    queryFn: readStates,
  });
  useQuery({
    queryKey: proposalContributionsKey(proposal.uuid),
    queryFn: readContributions,
  });
  return null;
};

describe('ChangePanelDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProtectedCallsPanelsList).mockResolvedValue({
      data: [
        {
          uuid: 'panel-1',
          name: 'Life Sciences',
          science_domain_details: [],
          science_sub_domain_details: [],
        },
      ],
    } as any);
    vi.mocked(proposalProposalsSetPanel).mockResolvedValue({} as any);
  });

  it('reads who may hold the roles and the step again after the move', async () => {
    const refetch = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <Page />
        <ChangePanelDialog resolve={{ proposal, refetch }} />
      </>,
    );
    await user.click(
      await screen.findByRole('radio', { name: /Life Sciences/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(vi.mocked(proposalProposalsSetPanel).mock.calls[0][0]).toMatchObject(
      { path: { uuid: 'proposal-uuid' }, body: { panel: 'panel-1' } },
    );
    await waitFor(() => expect(readCandidates).toHaveBeenCalledTimes(2));
    expect(readStates).toHaveBeenCalledTimes(2);
    expect(readContributions).toHaveBeenCalledTimes(2);
  });

  it("calls the panel by the call's own label", async () => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { proposal_field_config: { labels: { panel: 'Domain Panel' } } },
    } as any);
    renderWithProviders(<ChangePanelDialog resolve={{ proposal }} />);

    expect(await screen.findByText('Change Domain Panel')).toBeInTheDocument();
    expect(screen.queryByText('Change panel')).not.toBeInTheDocument();
  });
});
