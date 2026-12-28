import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  projectPermissionsReviewsClose,
  projectPermissionsReviewsRetrieve,
} from 'waldur-js-client';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { PendingMembershipReviewDialog } from './PendingMembershipReviewDialog';

vi.mock('@/project/team/ProjectUsersList', () => ({
  ProjectUsersList: () => null,
}));

const completeReview = async () => {
  renderWithProviders(
    <PendingMembershipReviewDialog
      resolve={{ reviewId: 'review-1', scope: 'project' }}
    />,
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Complete review' }),
  );
};

describe('PendingMembershipReviewDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('completes a pending review', async () => {
    vi.mocked(projectPermissionsReviewsRetrieve).mockResolvedValue({
      data: { is_pending: true },
    } as any);
    vi.mocked(projectPermissionsReviewsClose).mockResolvedValue({} as any);

    await completeReview();

    await waitFor(() =>
      expect(useNotify().showSuccess).toHaveBeenCalledWith(
        'Membership review has been completed.',
      ),
    );
    expect(projectPermissionsReviewsClose).toHaveBeenCalledWith({
      path: { uuid: 'review-1' },
    });
  });

  it('says who completed it when a co-manager was first', async () => {
    vi.mocked(projectPermissionsReviewsRetrieve).mockResolvedValue({
      data: { is_pending: false, reviewer_full_name: 'Henrik Ilves' },
    } as any);

    await completeReview();

    await waitFor(() =>
      expect(useNotify().showInfo).toHaveBeenCalledWith(
        'Henrik Ilves has already completed this review.',
      ),
    );
    expect(projectPermissionsReviewsClose).not.toHaveBeenCalled();
  });
});
