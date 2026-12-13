import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { proposalExpertContractsUncontractedList } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ExpertContractsSection } from './ExpertContractsSection';

const { tables, canUpdate } = vi.hoisted(() => ({
  tables: {} as Record<string, any>,
  canUpdate: { value: true },
}));

vi.mock('@/table/useTable', () => ({
  useTable: (options) => {
    tables[options.table] = options;
    return { fetch: vi.fn() };
  },
}));

const NO_FILTERS = {};
vi.mock('@/table/useFilterValues', () => ({
  useFilterValues: () => NO_FILTERS,
}));

vi.mock('@/table/Table', () => ({
  default: ({ title, columns, rows, rowActions }) => (
    <section aria-label={title}>
      {(rows ?? []).map((row) => (
        <div key={row.uuid} data-testid={`row-${row.uuid}`}>
          {columns.map((column, index) => (
            <span key={index}>{column.render({ row })}</span>
          ))}
          {rowActions ? rowActions({ row }) : null}
        </div>
      ))}
    </section>
  ),
}));

vi.mock('@/proposals/utils', async (importOriginal) => ({
  ...(await importOriginal()),
  canUpdateCall: () => canUpdate.value,
}));

const call = {
  uuid: 'call-uuid',
  rounds: [],
  requires_expert_contract: true,
} as any;

describe('ExpertContractsSection', () => {
  it('lists the contracts of the call and the roles held without one', () => {
    renderWithProviders(<ExpertContractsSection call={call} />);
    expect(
      screen.getByRole('region', { name: 'Expert contracts' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Roles without a signed contract' }),
    ).toBeInTheDocument();
    expect(tables.ExpertContracts.filter).toEqual({ call_uuid: 'call-uuid' });
    expect(
      screen.queryByText('The call does not require expert contracts.'),
    ).not.toBeInTheDocument();
  });

  it('asks for the roles without a contract in the round picked', async () => {
    vi.mocked(proposalExpertContractsUncontractedList).mockResolvedValueOnce({
      data: [
        {
          user_uuid: 'u1',
          user_full_name: 'Rita Reviewer',
          user_email: 'rita@example.com',
          role_name: 'CALL.REVIEWER',
          round_uuid: null,
          round_name: null,
        },
      ],
    } as any);
    renderWithProviders(<ExpertContractsSection call={call} />);
    const page = await tables.ExpertContractsUncontracted.fetchData({
      currentPage: 1,
      pageSize: 10,
      filter: { round_uuid: 'round-1' },
    });
    expect(proposalExpertContractsUncontractedList).toHaveBeenCalledWith({
      query: { call_uuid: 'call-uuid', round_uuid: 'round-1' },
    });
    expect(page.resultCount).toBe(1);
    expect(page.rows[0].uuid).toBe('u1-CALL.REVIEWER-call');
  });

  it('says when the call does not require contracts yet', () => {
    renderWithProviders(
      <ExpertContractsSection
        call={{ ...call, requires_expert_contract: false }}
      />,
    );
    expect(
      screen.getByText('The call does not require expert contracts.'),
    ).toBeInTheDocument();
  });

  it('shows nothing to manage to those who cannot update the call', () => {
    canUpdate.value = false;
    renderWithProviders(<ExpertContractsSection call={call} />);
    expect(
      screen.getByText(
        'Expert contracts are managed by those who can update the call.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Expert contracts' }),
    ).not.toBeInTheDocument();
    canUpdate.value = true;
  });
});
