import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assignmentItemsDecline } from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { createTestQueryClient, renderWithProviders } from '@/test/harness';

import { DeclineAssignmentAction } from './DeclineAssignmentAction';

const item = { uuid: 'item-1', proposal_name: 'Proposal A' } as any;

const decline = async (assignment = item) => {
  const { unmount } = renderWithProviders(
    <DeclineAssignmentAction item={assignment} />,
  );
  await userEvent.click(screen.getByRole('button', { name: /Decline/ }));
  unmount();
};

describe('DeclineAssignmentAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(assignmentItemsDecline).mockResolvedValue({ data: {} } as any);
  });

  it('asks for an optional reason', async () => {
    vi.mocked(useModal().confirm).mockResolvedValue({ input: '' } as any);
    await decline();

    expect(useModal().confirm).toHaveBeenCalledWith(
      'Decline assignment',
      expect.anything(),
      expect.objectContaining({ showInput: true, inputRequired: false }),
    );
  });

  it('sends the reason the reviewer gives', async () => {
    vi.mocked(useModal().confirm).mockResolvedValue({
      input: '  Co-author of the PI  ',
    } as any);
    await decline();

    await waitFor(() =>
      expect(assignmentItemsDecline).toHaveBeenCalledWith({
        path: { uuid: 'item-1' },
        body: { reason: 'Co-author of the PI' },
      }),
    );
  });

  it('falls back to a generic reason when none is given', async () => {
    vi.mocked(useModal().confirm).mockResolvedValue({ input: '' } as any);
    await decline();

    await waitFor(() =>
      expect(assignmentItemsDecline).toHaveBeenCalledWith({
        path: { uuid: 'item-1' },
        body: { reason: 'User declined' },
      }),
    );
  });

  it('suggests a conflict as the reason only where none can be reported', async () => {
    vi.mocked(useModal().confirm).mockResolvedValue({ input: '' } as any);
    await decline();
    expect(useModal().confirm).toHaveBeenLastCalledWith(
      'Decline assignment',
      expect.anything(),
      expect.objectContaining({
        inputPlaceholder: 'Optional, for example a conflict of interest',
      }),
    );

    await decline({ ...item, coi_confirmation_required: true });
    expect(useModal().confirm).toHaveBeenLastCalledWith(
      'Decline assignment',
      expect.anything(),
      expect.objectContaining({ inputPlaceholder: 'Optional' }),
    );
  });

  it('reads every batch and count again once declined', async () => {
    vi.mocked(useModal().confirm).mockResolvedValue({ input: '' } as any);
    const queryClient = createTestQueryClient();
    const keys = [
      ['myAssignmentBatchDetail', 'b-1'],
      ['table', 'MyAssignmentBatchesTable', 'first-page'],
      ['my-assignments-pending-count'],
      ['my-tasks-count', 'user-1'],
    ];
    keys.forEach((key) => queryClient.setQueryData(key, 1));
    renderWithProviders(<DeclineAssignmentAction item={item} />, {
      queryClient,
    });
    await userEvent.click(screen.getByRole('button', { name: /Decline/ }));

    await waitFor(() =>
      keys.forEach((key) =>
        expect(queryClient.getQueryState(key)?.isInvalidated, key[0]).toBe(
          true,
        ),
      ),
    );
  });
});
