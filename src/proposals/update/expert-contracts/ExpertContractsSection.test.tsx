import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { proposalExpertContractsExpertsList } from 'waldur-js-client';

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
  it('lists the contracts of the call and its experts', () => {
    renderWithProviders(<ExpertContractsSection call={call} />);
    expect(
      screen.getByRole('region', { name: 'Expert contracts' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Experts' })).toBeInTheDocument();
    expect(tables.ExpertContracts.filter).toEqual({ call_uuid: 'call-uuid' });
    expect(
      screen.queryByText('The call does not require expert contracts.'),
    ).not.toBeInTheDocument();
  });

  it('lists the experts of the round picked, those waiting first when asked', async () => {
    const row = (values: any) => ({
      user_full_name: 'Rita Reviewer',
      user_email: 'rita@example.com',
      round_name: 'Cut-off 1',
      assignments: [
        {
          kind: 'reviewer',
          name: 'Reviewer',
          proposal_uuid: null,
          proposal_name: null,
        },
      ],
      contract_state: 'none',
      contract_uuid: null,
      contract_round_uuid: null,
      expert_signed_on: null,
      ju_signed_on: null,
      signed_on: null,
      reference: null,
      ...values,
    });
    vi.mocked(proposalExpertContractsExpertsList).mockResolvedValue({
      data: [
        row({ user_uuid: 'u1', round_uuid: 'round-1', pending: true }),
        row({
          user_uuid: 'u2',
          round_uuid: 'round-1',
          pending: false,
          contract_state: 'signed',
        }),
      ],
    } as any);
    renderWithProviders(<ExpertContractsSection call={call} />);
    const page = await tables.ExpertContractsExperts.fetchData({
      currentPage: 1,
      pageSize: 10,
      filter: { round_uuid: 'round-1' },
    });
    expect(proposalExpertContractsExpertsList).toHaveBeenCalledWith({
      query: { call_uuid: 'call-uuid', round_uuid: 'round-1' },
    });
    expect(page.rows.map((r) => r.uuid)).toEqual(['u1-round-1', 'u2-round-1']);
    const waiting = await tables.ExpertContractsExperts.fetchData({
      currentPage: 1,
      pageSize: 10,
      filter: { waitingOnly: true },
    });
    expect(waiting.rows.map((r) => r.uuid)).toEqual(['u1-round-1']);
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
