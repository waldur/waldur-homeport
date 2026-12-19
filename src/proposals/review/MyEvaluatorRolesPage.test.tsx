import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  canConfirmNoConflict,
  canReportConflict,
  MyEvaluatorRolesPage,
} from './MyEvaluatorRolesPage';

const { rows, tableProps } = vi.hoisted(() => ({
  rows: [
    {
      uuid: 'open',
      proposal_uuid: 'p1',
      proposal_name: 'Open proposal',
      call_name: 'Call A',
      role_name: 'Lead rapporteur',
      is_lead: true,
      coi_confirmation_required: true,
      coi_confirmed_at: '2026-10-01T00:00:00Z',
      coi_declaration_only: false,
      awaits_coi_confirmation: false,
      has_standing_conflict: false,
      is_active: true,
      conflict_check: null,
      created: '2026-10-01T00:00:00Z',
    },
    {
      uuid: 'waiting',
      proposal_uuid: 'p2',
      proposal_name: 'Waiting proposal',
      call_name: 'Call B',
      role_name: 'Second rapporteur',
      is_lead: false,
      coi_confirmation_required: true,
      coi_confirmed_at: null,
      coi_declaration_only: false,
      awaits_coi_confirmation: true,
      is_active: true,
      conflict_check: {
        proposal_name: 'Waiting proposal',
        project_summary: 'Simulating plasma turbulence.',
        applicants: [{ full_name: 'Ada Applicant', organization: 'Uni A' }],
        requested_offerings: ['LUMI-C'],
      },
      created: '2026-10-02T00:00:00Z',
    },
    {
      uuid: 'conflicted',
      proposal_uuid: 'p3',
      proposal_name: 'Conflicted proposal',
      call_name: 'Call C',
      role_name: 'Second rapporteur',
      is_lead: false,
      coi_confirmation_required: true,
      coi_confirmed_at: '2026-10-01T00:00:00Z',
      coi_declaration_only: false,
      awaits_coi_confirmation: false,
      has_standing_conflict: true,
      is_active: true,
      conflict_check: null,
      created: '2026-10-03T00:00:00Z',
    },
    {
      uuid: 'contract',
      proposal_uuid: 'p4',
      proposal_name: 'Contract-bound proposal',
      call_name: 'Call D',
      role_name: 'Second rapporteur',
      is_lead: false,
      coi_confirmation_required: true,
      coi_confirmed_at: null,
      coi_declaration_only: false,
      awaits_coi_confirmation: true,
      awaits_expert_contract: true,
      has_standing_conflict: false,
      is_active: true,
      // The API serves no check until the contract is signed.
      conflict_check: null,
      created: '2026-10-04T00:00:00Z',
    },
    {
      uuid: 'contract-only',
      proposal_uuid: 'p5',
      proposal_name: 'Contract-only proposal',
      call_name: 'Call D',
      role_name: 'Second rapporteur',
      is_lead: false,
      coi_confirmation_required: false,
      coi_confirmed_at: null,
      coi_declaration_only: false,
      awaits_coi_confirmation: false,
      awaits_expert_contract: true,
      has_standing_conflict: false,
      is_active: true,
      conflict_check: null,
      created: '2026-10-05T00:00:00Z',
    },
  ] as any[],
  tableProps: { value: null as any },
}));

vi.mock('waldur-table/src/useTable', () => ({
  useTable: (options) => {
    tableProps.value = options;
    return { fetch: vi.fn() };
  },
}));

vi.mock('@/table/Table', () => ({
  default: ({
    columns,
    rowActions,
    expandableRow: ExpandableRow,
    isRowExpandable,
  }) => (
    <>
      {rows.map((row) => (
        <div key={row.uuid} data-testid={`row-${row.uuid}`}>
          {columns.map((column, index) => (
            <span key={index}>{column.render({ row })}</span>
          ))}
          {rowActions({ row, fetch: vi.fn() }) ? (
            <span>has actions</span>
          ) : null}
          {isRowExpandable(row) ? <ExpandableRow row={row} /> : null}
        </div>
      ))}
    </>
  ),
}));

vi.mock('./tabs', () => ({
  useMyReviewsTabs: () => [],
  useReviewingStanding: () => ({ reviewing: false }),
}));

vi.mock('@/core/Link', () => ({
  Link: ({ label }) => <a href="#proposal">{label}</a>,
}));

describe('MyEvaluatorRolesPage', () => {
  it('lists the viewer’s active roles, opening only the confirmed ones', () => {
    renderWithProviders(<MyEvaluatorRolesPage />);
    expect(tableProps.value.filter).toMatchObject({ is_active: true });

    expect(
      screen.getByRole('link', { name: 'Open proposal' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Lead')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();

    // Awaiting the conflict-of-interest confirmation: no way in yet, and
    // the confirmation is offered instead.
    expect(
      screen.queryByRole('link', { name: 'Waiting proposal' }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText('Waiting proposal')[0]).toBeInTheDocument();
    expect(screen.getByTestId('row-waiting')).toHaveTextContent(
      'Awaiting confirmation',
    );
    expect(screen.getByTestId('row-waiting')).toHaveTextContent('has actions');
    // A conflict may come to light after the confirmation: still reportable.
    expect(screen.getByTestId('row-open')).toHaveTextContent('has actions');
  });

  it('shows what the holder checks for a conflict before confirming', () => {
    renderWithProviders(<MyEvaluatorRolesPage />);
    const waiting = screen.getByTestId('row-waiting');
    expect(waiting).toHaveTextContent('Simulating plasma turbulence.');
    expect(waiting).toHaveTextContent('Ada Applicant — Uni A');
    expect(waiting).toHaveTextContent('LUMI-C');
    // Only the role awaiting the confirmation carries a check.
    expect(screen.getAllByTestId('conflict-check')).toHaveLength(1);
  });

  it('closes the proposal once a conflict is on record', () => {
    renderWithProviders(<MyEvaluatorRolesPage />);
    expect(
      screen.queryByRole('link', { name: 'Conflicted proposal' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Conflict recorded: no access'),
    ).toBeInTheDocument();
    // Already on record: nothing left to confirm or report.
    expect(screen.getByTestId('row-conflicted')).not.toHaveTextContent(
      'has actions',
    );
  });
});

describe('a role waiting for its expert contract', () => {
  it('keeps the proposal closed and says the confirmation follows the contract', () => {
    renderWithProviders(<MyEvaluatorRolesPage />);
    expect(
      screen.queryByRole('link', { name: 'Contract-bound proposal' }),
    ).not.toBeInTheDocument();
    const row = screen.getByTestId('row-contract');
    expect(row).toHaveTextContent(
      'Opens once your contract is signed and you confirm no conflict of interest',
    );
    // Nothing to confirm yet: the column says what it waits for.
    expect(row).toHaveTextContent('Waiting for your contract');
    expect(row).not.toHaveTextContent('Awaiting confirmation');
    // A conflict may still be reported.
    expect(row).toHaveTextContent('has actions');
  });

  it('says the signature alone opens it when no confirmation is asked', () => {
    renderWithProviders(<MyEvaluatorRolesPage />);
    expect(
      screen.queryByRole('link', { name: 'Contract-only proposal' }),
    ).not.toBeInTheDocument();
    const row = screen.getByTestId('row-contract-only');
    expect(row).toHaveTextContent('Opens once your contract is signed');
    expect(row).not.toHaveTextContent('confirm no conflict');
    expect(row).not.toHaveTextContent('Waiting for your contract');
    expect(row).toHaveTextContent('No conflict on record');
  });

  it('is confirmed once the contract is signed, not before', () => {
    expect(
      canConfirmNoConflict({
        awaits_coi_confirmation: true,
        awaits_expert_contract: true,
      } as any),
    ).toBe(false);
    expect(
      canConfirmNoConflict({
        awaits_coi_confirmation: true,
        awaits_expert_contract: false,
      } as any),
    ).toBe(true);
    expect(
      canConfirmNoConflict({
        awaits_coi_confirmation: false,
        awaits_expert_contract: false,
      } as any),
    ).toBe(false);
  });
});

describe('canReportConflict', () => {
  it('allows a report before or after confirming, not twice or once revoked', () => {
    expect(
      canReportConflict({
        is_active: true,
        has_standing_conflict: false,
      } as any),
    ).toBe(true);
    expect(
      canReportConflict({
        is_active: true,
        has_standing_conflict: true,
      } as any),
    ).toBe(false);
    expect(
      canReportConflict({
        is_active: false,
        has_standing_conflict: false,
      } as any),
    ).toBe(false);
  });
});
