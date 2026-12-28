import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  assignmentItemsReportConflict,
  proposalRoleAssignmentsReportConflict,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { formatAffiliations } from './ConflictCheckCard';
import {
  reportConflictBody,
  ReportConflictDialog,
} from './ReportConflictDialog';

const assignment = {
  uuid: 'assignment-1',
  proposal_name: 'Plasma proposal',
} as any;

describe('reportConflictBody', () => {
  it('leaves the severity to the call unless one is chosen', () => {
    expect(
      reportConflictBody({
        coi_type: 'INST_SAME',
        description: '  Same lab  ',
      }),
    ).toEqual({ coi_type: 'INST_SAME', description: 'Same lab' });
    expect(
      reportConflictBody({
        coi_type: 'COAUTH_RECENT',
        description: 'Paper in 2025',
        severity: 'apparent',
      }),
    ).toEqual({
      coi_type: 'COAUTH_RECENT',
      description: 'Paper in 2025',
      severity: 'apparent',
    });
  });
});

describe('formatAffiliations', () => {
  it('reads a list or a mapping of affiliations', () => {
    expect(formatAffiliations(['staff@uni.example', ''])).toEqual([
      'staff@uni.example',
    ]);
    expect(
      formatAffiliations({ org: 'Uni A', roles: ['member', 'faculty'] }),
    ).toEqual(['Uni A', 'member', 'faculty']);
    expect(formatAffiliations(null)).toEqual([]);
  });
});

describe('ReportConflictDialog', () => {
  it('needs a type and a description before reporting', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalRoleAssignmentsReportConflict).mockResolvedValueOnce(
      {} as any,
    );
    const refetch = vi.fn();
    renderWithProviders(
      <ReportConflictDialog resolve={{ assignment, refetch }} />,
    );
    const submit = screen.getByRole('button', { name: 'Report conflict' });
    expect(submit).toBeDisabled();

    await user.click(screen.getAllByRole('combobox')[0]);
    await user.click(await screen.findByText('Same institution'));
    await user.type(screen.getByLabelText(/Description/), 'Same lab as the PI');
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() =>
      expect(proposalRoleAssignmentsReportConflict).toHaveBeenCalledWith({
        path: { uuid: 'assignment-1' },
        body: { coi_type: 'INST_SAME', description: 'Same lab as the PI' },
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('reports a conflict with a proposal offered for review', async () => {
    const user = userEvent.setup();
    vi.mocked(assignmentItemsReportConflict).mockResolvedValueOnce({} as any);
    vi.mocked(proposalRoleAssignmentsReportConflict).mockClear();
    renderWithProviders(
      <ReportConflictDialog
        resolve={{
          item: { uuid: 'item-1', proposal_name: 'Plasma proposal' } as any,
        }}
      />,
    );
    expect(
      screen.getByText(/You cannot accept its review from now on/),
    ).toBeInTheDocument();
    await user.click(screen.getAllByRole('combobox')[0]);
    await user.click(await screen.findByText('Same institution'));
    await user.type(screen.getByLabelText(/Description/), 'Same lab');
    const submit = screen.getByRole('button', { name: 'Report conflict' });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);

    await waitFor(() =>
      expect(assignmentItemsReportConflict).toHaveBeenCalledWith({
        path: { uuid: 'item-1' },
        body: { coi_type: 'INST_SAME', description: 'Same lab' },
      }),
    );
    expect(proposalRoleAssignmentsReportConflict).not.toHaveBeenCalled();
  });

  it('takes a description of only spaces for none', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ReportConflictDialog resolve={{ assignment, refetch: vi.fn() }} />,
    );
    const submit = screen.getByRole('button', { name: 'Report conflict' });
    await user.click(screen.getAllByRole('combobox')[0]);
    await user.click(await screen.findByText('Same institution'));
    await user.type(screen.getByLabelText(/Description/), '   ');
    expect(submit).toBeDisabled();
  });

  it('goes back where it was opened from on Cancel', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const { closeDialog } = useModal();
    vi.mocked(closeDialog).mockClear();
    renderWithProviders(
      <ReportConflictDialog resolve={{ assignment, onCancel }} />,
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(closeDialog).not.toHaveBeenCalled();
  });
});
