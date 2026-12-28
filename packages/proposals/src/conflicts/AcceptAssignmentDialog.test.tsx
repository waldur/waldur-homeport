import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { assignmentItemsAccept } from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { AcceptAssignmentDialog } from './AcceptAssignmentDialog';
import { ReportConflictDialog } from './ReportConflictDialog';

const item = {
  uuid: 'item-1',
  proposal_name: 'Plasma proposal',
  coi_confirmation_required: true,
  coi_declaration_text: 'No ties to the applicants.',
  conflict_check: {
    proposal_name: 'Plasma proposal',
    project_summary: '',
    applicants: [{ full_name: 'Rachel Carson' }],
    requested_offerings: ['HPC Premium Allocation'],
  },
} as any;

const invalidateQueries = [{ queryKey: ['assignments'] }];

const renderDialog = (overrides = {}) =>
  renderWithProviders(
    <AcceptAssignmentDialog
      resolve={{ item: { ...item, ...overrides }, invalidateQueries }}
    />,
  );

const acceptButton = () =>
  screen.getByRole('button', { name: 'Accept assignment' });

describe('AcceptAssignmentDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(assignmentItemsAccept).mockResolvedValue({} as any);
  });

  it('shows what there is to decide on, and the declaration', () => {
    renderDialog();
    expect(screen.getByText('Rachel Carson')).toBeInTheDocument();
    expect(screen.getByText('HPC Premium Allocation')).toBeInTheDocument();
    expect(screen.getByText('No ties to the applicants.')).toBeInTheDocument();
    expect(screen.queryByText('Summary')).not.toBeInTheDocument();
  });

  it('words the declaration itself when the call does not', () => {
    renderDialog({ coi_declaration_text: '' });
    expect(
      screen.getByText(
        /no conflict of interest with the proposal Plasma proposal/,
      ),
    ).toBeInTheDocument();
  });

  it('accepts only once the declaration is confirmed', async () => {
    const user = userEvent.setup();
    renderDialog();
    expect(acceptButton()).toBeDisabled();

    await user.click(screen.getByLabelText('I confirm the declaration above'));
    await user.click(acceptButton());

    await waitFor(() =>
      expect(assignmentItemsAccept).toHaveBeenCalledWith({
        path: { uuid: 'item-1' },
        body: { coi_confirmed: true },
      }),
    );
  });

  it('offers to report a conflict instead', async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole('button', { name: 'Report a conflict' }));

    expect(useModal().openDialog).toHaveBeenCalledWith(ReportConflictDialog, {
      resolve: { item, invalidateQueries, onCancel: expect.any(Function) },
      size: 'md',
    });
    expect(assignmentItemsAccept).not.toHaveBeenCalled();
  });

  it('comes back when reporting a conflict is cancelled', async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole('button', { name: 'Report a conflict' }));

    const { openDialog } = useModal();
    const { resolve } = vi.mocked(openDialog).mock.calls[0][1] as any;
    resolve.onCancel();
    expect(openDialog).toHaveBeenLastCalledWith(AcceptAssignmentDialog, {
      resolve: { item, invalidateQueries },
      size: 'lg',
    });
  });

  it('takes no confirmation while a conflict is on record', () => {
    renderDialog({ conflict_check: null });
    expect(
      screen.getByText('A conflict of interest is on record'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(acceptButton()).toBeDisabled();
  });
});
