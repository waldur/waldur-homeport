import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResubmissionCandidatesList,
  proposalProposalsSetResubmission,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ResubmissionField } from './ResubmissionField';

const earlier = {
  uuid: 'earlier-1',
  name: 'First attempt',
  slug: 'p-1',
  call_name: 'AI for Science',
  round_name: 'October cut-off',
  submitted_at: null,
};
const draft = { uuid: 'proposal-1', state: 'draft', resubmission_of: null };

const render = (proposal = {}, candidates = [earlier]) => {
  vi.mocked(proposalProposalsResubmissionCandidatesList).mockResolvedValue({
    data: candidates,
  } as any);
  renderWithProviders(
    <ResubmissionField proposal={{ ...draft, ...proposal } as any} />,
  );
  return userEvent.setup();
};

describe('ResubmissionField', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsSetResubmission).mockResolvedValue({
      data: {},
    } as any);
  });

  it('saves the earlier proposal picked', async () => {
    const user = render();
    await user.click(
      await screen.findByLabelText('Resubmission of an earlier proposal'),
    );
    await user.click(
      await screen.findByText(
        'First attempt (AI for Science, October cut-off)',
      ),
    );
    await waitFor(() =>
      expect(proposalProposalsSetResubmission).toHaveBeenCalledWith({
        path: { uuid: 'proposal-1' },
        body: { resubmission_of: 'earlier-1' },
      }),
    );
  });

  it('is not shown when there is nothing to resubmit', async () => {
    render({}, []);
    await waitFor(() =>
      expect(proposalProposalsResubmissionCandidatesList).toHaveBeenCalled(),
    );
    expect(screen.queryByTestId('resubmission-field')).toBeNull();
  });

  it('is asked on a draft only', () => {
    render({ state: 'in_review', resubmission_of: earlier });
    expect(proposalProposalsResubmissionCandidatesList).not.toHaveBeenCalled();
    expect(screen.queryByTestId('resubmission-field')).toBeNull();
  });

  it('keeps showing the one named when it is no longer offered', async () => {
    render({ resubmission_of: earlier }, []);
    expect(await screen.findByText(/First attempt/)).toBeInTheDocument();
  });
});
