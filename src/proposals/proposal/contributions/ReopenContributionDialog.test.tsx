import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsReopenContribution } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ReopenContributionDialog } from './ReopenContributionDialog';

const step = { step_name: 'Scientific review', status: 'completed' } as any;

const renderDialog = (overrides) =>
  renderWithProviders(
    <ReopenContributionDialog
      resolve={{
        proposal: { uuid: 'proposal-1' },
        step,
        title: 'Grace Reviewer',
        revision: true,
        ...overrides,
      }}
    />,
  );

const submit = () => screen.getByRole('button', { name: 'Request changes' });

describe('ReopenContributionDialog', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsReopenContribution).mockResolvedValue({} as any);
  });

  it('reopens a review with what is to change', async () => {
    renderDialog({ reviewUuid: 'review-1' });
    const user = userEvent.setup();
    expect(submit()).toBeDisabled();
    await user.type(
      screen.getByRole('textbox', { name: /Message to the reviewer/ }),
      '  Explain the score. ',
    );
    await user.click(submit());
    await waitFor(() =>
      expect(proposalProposalsReopenContribution).toHaveBeenCalledWith({
        path: { uuid: 'proposal-1' },
        body: { review_uuid: 'review-1', message: 'Explain the score.' },
      }),
    );
  });

  it('says that a step the proposal has left stays completed', () => {
    renderDialog({ contributionUuid: 'contribution-1' });
    expect(screen.getByText(/The step stays completed/)).toBeInTheDocument();
  });

  it('says nothing of it while the step runs', () => {
    renderDialog({ contributionUuid: 'contribution-1', revision: false });
    expect(screen.queryByText(/The step stays completed/)).toBeNull();
    expect(screen.getByText(/The applicant is not told/)).toBeInTheDocument();
  });

  it('says what reopening one of several assessments does to the pick', () => {
    const assessment = {
      status: 'submitted',
      is_additional: true,
      is_picked: false,
      stands: false,
    };
    const { unmount } = renderDialog({
      contributionUuid: 'contribution-1',
      revision: false,
      assessment,
    });
    expect(
      screen.getByText(/submitting it again undoes a pick/),
    ).toBeInTheDocument();
    unmount();
    renderDialog({
      contributionUuid: 'contribution-1',
      revision: false,
      assessment: { ...assessment, is_picked: true, stands: true },
    });
    expect(screen.getByText(/It is no longer picked/)).toBeInTheDocument();
  });
});
