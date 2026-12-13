import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsRetrieve } from 'waldur-js-client';

import { renderHookWithProviders } from '@/test/harness';

import {
  invalidateProposalCanSubmit,
  useProposalCanSubmit,
} from './useProposalCanSubmit';

const refused = {
  can_submit: false,
  error: 'Requested amounts are missing for the following offerings: HPC.',
  code: null,
  unanswered_questions: null,
};

const setup = () =>
  renderHookWithProviders(({ proposal }) => useProposalCanSubmit(proposal), {
    initialProps: { proposal: { uuid: 'p1', can_submit: refused } },
  });

describe('useProposalCanSubmit', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts from the verdict the proposal was loaded with', () => {
    const { result } = setup();
    expect(result.current.data).toEqual(refused);
    expect(proposalProposalsRetrieve).not.toHaveBeenCalled();
  });

  it('picks up a lifted refusal once the resources change', async () => {
    // The applicant fills in the missing amount: the backend now allows it,
    // and Submit must follow without a page reload.
    vi.mocked(proposalProposalsRetrieve).mockResolvedValue({
      data: {
        can_submit: {
          can_submit: true,
          error: null,
          code: null,
          unanswered_questions: null,
        },
      },
    } as any);
    const { queryClient, result } = setup();

    await act(() => invalidateProposalCanSubmit(queryClient, 'p1'));

    await waitFor(() =>
      expect(result.current.data).toEqual({
        can_submit: true,
        error: null,
        code: null,
        unanswered_questions: null,
      }),
    );
    expect(proposalProposalsRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'p1' },
    });
  });

  it('follows the proposal when a background refetch brings a new verdict', async () => {
    // A revisit renders the cached proposal first; the refetched one arrives
    // after the query already exists.
    const { result, rerender } = setup();

    const allowed = {
      can_submit: true,
      error: null,
      code: null,
      unanswered_questions: null,
    };
    rerender({ proposal: { uuid: 'p1', can_submit: allowed } });

    await waitFor(() => expect(result.current.data).toEqual(allowed));
    expect(proposalProposalsRetrieve).not.toHaveBeenCalled();
  });
});
