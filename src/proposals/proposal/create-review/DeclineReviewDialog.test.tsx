import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalReviewsReject } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { DeclineReviewDialog } from './DeclineReviewDialog';

const refetch = vi.fn();

const renderDialog = () =>
  renderWithProviders(
    <DeclineReviewDialog
      resolve={{
        review: { uuid: 'review-1', proposal_name: 'Quantum sensing' },
        refetch,
      }}
    />,
  );

const confirm = () =>
  userEvent.click(screen.getByRole('button', { name: 'Decline review' }));

describe('DeclineReviewDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalReviewsReject).mockResolvedValue({ data: {} } as any);
  });

  it('sends the reason the reviewer gives', async () => {
    renderDialog();
    await userEvent.type(
      screen.getByLabelText(/Reason/),
      '  I work with the PI.  ',
    );
    await confirm();

    await waitFor(() =>
      expect(proposalReviewsReject).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: { reason: 'I work with the PI.' },
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('declines without a reason', async () => {
    renderDialog();
    await confirm();

    await waitFor(() =>
      expect(proposalReviewsReject).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: {},
      }),
    );
  });

  it('refuses a reason longer than the backend takes', async () => {
    renderDialog();
    await userEvent.click(screen.getByLabelText(/Reason/));
    await userEvent.paste('x'.repeat(2001));

    expect(
      screen.getByRole('button', { name: 'Decline review' }),
    ).toBeDisabled();
  });
});
