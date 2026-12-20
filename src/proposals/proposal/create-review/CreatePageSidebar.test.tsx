import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Proposal, ProposalReview } from '@/proposals/types';
import { useUser } from '@/workspace/hooks';

import { CreatePageSidebar } from './CreatePageSidebar';

// Only the review's actions are under test.
vi.mock('@/navigation/ScrollSpyNav', () => ({ ScrollSpyNav: () => null }));
vi.mock('@/proposals/ProposalCostTotal', () => ({
  ProposalCostTotal: () => null,
}));
vi.mock('@/proposals/useProposalResourceRows', () => ({
  useProposalResourceRows: () => ({ data: [] }),
}));
vi.mock('@/proposals/callQueries', () => ({
  useCallFixedDuration: () => undefined,
}));
vi.mock('@/modal/useManagedMutation', () => ({
  useManagedMutation: () => ({ mutate: vi.fn(), isPending: false }),
}));

const review = {
  uuid: 'review-1',
  state: 'in_review',
  reviewer_uuid: 'reviewer',
  proposal_name: 'Quantum sensing',
} as unknown as ProposalReview;

const renderAs = (user) => {
  vi.mocked(useUser).mockReturnValue(user);
  return render(
    <CreatePageSidebar
      steps={[]}
      review={review}
      proposal={{ uuid: 'proposal-1' } as Proposal}
    />,
  );
};

const actions = () => [
  screen.getByRole('button', { name: 'Submit review' }),
  screen.getByRole('button', { name: 'Decline review' }),
];

describe('CreatePageSidebar review actions', () => {
  it('lets the reviewer submit or decline their review', () => {
    renderAs({ uuid: 'reviewer', is_staff: false });

    for (const button of actions()) {
      expect(button).toBeEnabled();
    }
  });

  it('lets staff act on the review', () => {
    renderAs({ uuid: 'admin', is_staff: true });

    for (const button of actions()) {
      expect(button).toBeEnabled();
    }
  });

  it('shows a call manager the actions disabled, saying who may use them', () => {
    renderAs({ uuid: 'manager', is_staff: false });

    for (const button of actions()) {
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription(
        /Only the reviewer assigned to this review/,
      );
    }
  });
});
