import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsReviewResubmission } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ReviewResubmissionDialog } from './ReviewResubmissionDialog';

const render = (confirmedAt: string | null = null) => {
  renderWithProviders(
    <ReviewResubmissionDialog
      resolve={{
        proposal: {
          uuid: 'proposal-1',
          resubmission_of: {
            uuid: 'e',
            name: 'First attempt',
            call_name: 'AI',
          },
          resubmission_confirmed_at: confirmedAt,
        } as any,
      }}
    />,
  );
  return userEvent.setup();
};
const body = () =>
  vi.mocked(proposalProposalsReviewResubmission).mock.calls[0][0].body;

describe('ReviewResubmissionDialog', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsReviewResubmission)
      .mockReset()
      .mockResolvedValue({ data: {} } as any);
  });

  it('confirms the link', async () => {
    const user = render();
    expect(screen.getByText(/First attempt \(AI\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(body()).toEqual({ confirmed: true, reason: '' }),
    );
  });

  it('clears it, with a reason', async () => {
    const user = render();
    await user.click(screen.getByLabelText(/^Not a resubmission/));
    await user.type(screen.getByLabelText(/^Reason/), 'Another topic');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(body()).toEqual({ confirmed: false, reason: 'Another topic' }),
    );
  });

  it('only removes the link once confirmed', async () => {
    const user = render('2026-12-24T10:00:00Z');
    expect(screen.queryByRole('radio')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Remove link' }));
    await waitFor(() =>
      expect(body()).toEqual({ confirmed: false, reason: '' }),
    );
  });
});
