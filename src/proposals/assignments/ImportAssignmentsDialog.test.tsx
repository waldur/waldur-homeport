import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsImportAssignments } from 'waldur-js-client';

import saveAsCsv from '@/table/exporters/csv';
import { renderWithProviders } from '@/test/harness';

import { ImportAssignmentsDialog } from './ImportAssignmentsDialog';

vi.mock('@/table/exporters/csv', () => ({ default: vi.fn() }));

const call = {
  uuid: 'call-1',
  rounds: [{ uuid: 'round-1', name: 'Round 1', start_time: '2026-01-01' }],
} as any;

const file = new File(['proposal_slug,reviewer_email'], 'assign.csv', {
  type: 'text/csv',
});

const row = (line: number, status: string, reason = '') => ({
  row: line,
  proposal_uuid: `p${line}`,
  proposal_slug: `CALL-00${line}`,
  proposal_name: `Proposal ${line}`,
  reviewer_email: `r${line}@example.com`,
  status,
  reason,
});

const answer = (dryRun: boolean, rows, totals) => ({
  data: {
    dry_run: dryRun,
    rows,
    totals: {
      ready: 0,
      created: 0,
      coi_blocked: 0,
      skipped: 0,
      error: 0,
      ...totals,
    },
    batch_uuids: [],
  },
});

const checkedRows = [
  row(2, 'ready'),
  row(3, 'coi_blocked', 'A conflict of interest blocks this assignment.'),
  row(
    4,
    'error',
    "Over the reviewer's workload limit: 5 open assignments and a limit of 5. Set override_workload_limit to assign anyway.",
  ),
];

const refetch = vi.fn();
const importMock = vi.mocked(proposalProtectedCallsImportAssignments);

const checkFile = async () => {
  await userEvent.upload(screen.getByTestId('upload'), file);
  await userEvent.click(screen.getByRole('button', { name: 'Check the file' }));
};

const renderDialog = () =>
  renderWithProviders(<ImportAssignmentsDialog resolve={{ call, refetch }} />);

describe('ImportAssignmentsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('checks the file first and shows what each row would do', async () => {
    importMock.mockResolvedValue(
      answer(true, checkedRows, { ready: 1, coi_blocked: 1, error: 1 }) as any,
    );
    renderDialog();
    await checkFile();

    expect(await screen.findByText('CALL-002: Proposal 2')).toBeInTheDocument();
    expect(importMock).toHaveBeenCalledTimes(1);
    expect(importMock).toHaveBeenCalledWith({
      path: { uuid: 'call-1' },
      body: {
        round: 'round-1',
        file,
        dry_run: true,
        override_workload_limit: false,
      },
    });
    const totals = within(screen.getByTestId('import-totals'));
    expect(totals.getByText('Ready: 1')).toBeInTheDocument();
    expect(totals.getByText('Not assigned: 1')).toBeInTheDocument();
    expect(totals.queryByText(/Skipped/)).not.toBeInTheDocument();
    expect(
      screen.getByText('A conflict of interest blocks this assignment.'),
    ).toBeInTheDocument();
    // Without the API's flag, which the dialog offers as a switch.
    expect(
      screen.getByText(
        "Over the reviewer's workload limit: 5 open assignments and a limit of 5.",
      ),
    ).toBeInTheDocument();
    expect(refetch).not.toHaveBeenCalled();
  });

  it('creates the batches from the same file once confirmed', async () => {
    importMock
      .mockResolvedValueOnce(answer(true, checkedRows, { ready: 1 }) as any)
      .mockResolvedValueOnce(
        answer(false, [row(2, 'created')], { created: 1 }) as any,
      );
    renderDialog();
    await userEvent.click(screen.getByRole('checkbox'));
    await checkFile();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Create batches' }),
    );

    expect(await screen.findByText('Created: 1')).toBeInTheDocument();
    expect(importMock).toHaveBeenLastCalledWith({
      path: { uuid: 'call-1' },
      body: {
        round: 'round-1',
        file,
        dry_run: false,
        override_workload_limit: true,
      },
    });
    expect(refetch).toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: 'Create batches' }),
    ).not.toBeInTheDocument();
  });

  it('goes back to the form as it was filled in', async () => {
    importMock.mockResolvedValue(
      answer(true, checkedRows, { ready: 1 }) as any,
    );
    renderDialog();
    await checkFile();
    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));

    expect(screen.getByText(/assign\.csv/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(
      screen.getByRole('button', { name: 'Check the file' }),
    );
    await waitFor(() =>
      expect(importMock.mock.lastCall[0].body).toMatchObject({
        file,
        dry_run: true,
        override_workload_limit: true,
      }),
    );
  });

  it('creates nothing when no row can be assigned', async () => {
    importMock.mockResolvedValue(
      answer(true, [row(2, 'error', 'No proposal of this call has this ID.')], {
        error: 1,
      }) as any,
    );
    renderDialog();
    await checkFile();

    expect(
      await screen.findByRole('button', { name: 'Create batches' }),
    ).toBeDisabled();
  });

  it('shows why the backend refuses the file', async () => {
    const reason = 'The file is not UTF-8 text.';
    importMock.mockRejectedValue({
      file: [reason],
      status: 400,
      response: { status: 400 },
    });
    renderDialog();
    await checkFile();

    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Check the file' }),
    ).toBeInTheDocument();
  });

  it('offers a sample file with the columns the import reads', async () => {
    renderDialog();
    await userEvent.click(
      screen.getByRole('button', { name: 'Download a sample file' }),
    );
    await waitFor(() =>
      expect(saveAsCsv).toHaveBeenCalledWith(
        'reviewer_assignments',
        expect.arrayContaining([['proposal_slug', 'reviewer_email']]),
      ),
    );
  });
});
