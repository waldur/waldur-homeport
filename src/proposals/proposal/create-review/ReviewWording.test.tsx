import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Proposal, ProposalReview } from '@/proposals/types';
import { useUser } from '@/workspace/hooks';

import { ConflictOfInterestNotice } from './ConflictOfInterestNotice';
import { ReviewHeader } from './ReviewHeader';

vi.mock('@/proposals/workflow/WorkflowStepBadge', () => ({
  WorkflowStepBadge: () => null,
}));

const review = {
  uuid: 'review-1',
  state: 'in_review',
  reviewer_uuid: 'reviewer',
  coi_confirmation_required: true,
  coi_confirmed: false,
} as unknown as ProposalReview;

const proposal = {
  uuid: 'proposal-1',
  name: 'Quantum sensing',
} as unknown as Proposal;

const renderAs = (user) => {
  vi.mocked(useUser).mockReturnValue(user);
  return render(
    <>
      <ReviewHeader review={review} proposal={proposal} />
      <ConflictOfInterestNotice review={review} />
    </>,
  );
};

describe('review page wording', () => {
  it('gives the reviewer their instructions', () => {
    renderAs({ uuid: 'reviewer', is_staff: false });

    expect(
      screen.getByText(/Please review the application below/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You will be asked to confirm you have no conflict/),
    ).toBeInTheDocument();
  });

  it.each([
    ['a call manager', { uuid: 'manager', is_staff: false }],
    ['staff', { uuid: 'admin', is_staff: true }],
  ])("tells %s whose review it is, not the reviewer's steps", (_, user) => {
    renderAs(user);

    expect(
      screen.getByText(/You are viewing another reviewer's review/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/The reviewer will be asked to confirm/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Please review the application/)).toBeNull();
    expect(screen.queryByText(/decline the review now/)).toBeNull();
  });
});
