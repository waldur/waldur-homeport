import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assignmentItemsAccept } from 'waldur-js-client';

import { AcceptAssignmentDialog } from 'waldur-proposals';

import { useModal } from '@/modal/actions';
import { createTestQueryClient, renderWithProviders } from '@/test/harness';

import { AcceptAssignmentAction } from './AcceptAssignmentAction';

const item = { uuid: 'item-1', proposal_name: 'Proposal A' } as any;

// The lists and counts an answer changes: of every batch, as a conflict
// reported blocks each assignment of the proposal.
const ANSWER_QUERIES = [
  ['myAssignmentBatchDetail', 'b-1'],
  ['myAssignmentBatchDetail', 'b-2'],
  ['table', 'MyAssignmentBatchesTable', 'first-page'],
  ['my-assignments-pending-count'],
  ['my-tasks-count', 'user-1'],
  ['reviews-count', 'user-1'],
];

const clientWithAnswerQueries = () => {
  const queryClient = createTestQueryClient();
  ANSWER_QUERIES.forEach((key) => queryClient.setQueryData(key, 1));
  return queryClient;
};

const accept = async (assignment: any, queryClient?: QueryClient) => {
  renderWithProviders(
    <AcceptAssignmentAction item={assignment} callUuid="call-uuid" />,
    {
      queryClient,
    },
  );
  await userEvent.click(screen.getByRole('button', { name: /Accept/ }));
};

describe('AcceptAssignmentAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(assignmentItemsAccept).mockResolvedValue({ data: {} } as any);
  });

  it('accepts at once on a call that asks for no declaration', async () => {
    await accept({ ...item, coi_confirmation_required: false });

    await waitFor(() =>
      expect(assignmentItemsAccept).toHaveBeenCalledWith({
        path: { uuid: 'item-1' },
      }),
    );
    expect(useModal().openDialog).not.toHaveBeenCalled();
  });

  it('asks for the declaration first where the call requires it', async () => {
    const assignment = { ...item, coi_confirmation_required: true };
    await accept(assignment);

    expect(useModal().openDialog).toHaveBeenCalledWith(
      AcceptAssignmentDialog,
      expect.objectContaining({
        resolve: expect.objectContaining({ item: assignment }),
      }),
    );
    expect(assignmentItemsAccept).not.toHaveBeenCalled();
  });

  it('reads every batch and count again once accepted', async () => {
    const queryClient = clientWithAnswerQueries();
    await accept({ ...item, coi_confirmation_required: false }, queryClient);

    await waitFor(() =>
      ANSWER_QUERIES.forEach((key) =>
        expect(queryClient.getQueryState(key)?.isInvalidated, key[0]).toBe(
          true,
        ),
      ),
    );
  });

  it('has the declaration dialog read them again too', async () => {
    const queryClient = clientWithAnswerQueries();
    await accept({ ...item, coi_confirmation_required: true }, queryClient);

    const { resolve } = vi.mocked(useModal().openDialog).mock
      .calls[0][1] as any;
    await Promise.all(
      resolve.invalidateQueries.map((filters) =>
        queryClient.invalidateQueries(filters),
      ),
    );
    ANSWER_QUERIES.forEach((key) =>
      expect(queryClient.getQueryState(key)?.isInvalidated, key[0]).toBe(true),
    );
  });
});
