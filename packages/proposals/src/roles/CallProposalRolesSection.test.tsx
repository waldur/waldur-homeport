import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { CallProposalRolesSection } from './CallProposalRolesSection';

const { rows, dropdowns, steps } = vi.hoisted(() => ({
  steps: {
    value: [{ uuid: 'assign', assigns_roles: ['lead', 'external'] }] as
      any[] | undefined,
  },
  rows: [
    {
      uuid: 'lead',
      name: 'Lead rapporteur',
      eligible_from: 'call_role:panel_member',
      min_holders: 1,
      max_holders: 1,
      allows_lead: true,
      description: 'Writes the consolidated report.',
      eligible_count: 0,
      holders_warning:
        "The call has no panel members, but each proposal needs 1 holder of the role 'Lead rapporteur': add panel members in the call's Team tab.",
    },
    {
      uuid: 'external',
      name: 'External expert',
      eligible_from: 'any_user',
      min_holders: 2,
      max_holders: null,
      allows_lead: false,
      description: '',
      eligible_count: null,
      holders_warning: null,
    },
  ] as any[],
  dropdowns: { value: [] as any[] },
}));

vi.mock('./queries', () => ({
  useCallStepsNamingRoles: () => ({ data: steps.value, refetch: vi.fn() }),
}));

vi.mock('waldur-table/src/useTable', () => ({
  useTable: () => ({ fetch: vi.fn() }),
}));

vi.mock('waldur-table/src/BaseTable', () => ({
  default: ({ columns, rowActions, expandableRow: Expanded, title }) => (
    <>
      <h2>{title}</h2>
      {rows.map((row) => (
        <div key={row.uuid} data-testid={`row-${row.uuid}`}>
          {columns.map((column, index) => (
            <span key={index}>{column.render({ row })}</span>
          ))}
          {rowActions({ row, fetch: vi.fn() })}
          <Expanded row={row} fetch={vi.fn()} />
        </div>
      ))}
    </>
  ),
}));

vi.mock('waldur-table/src/ActionsDropdown', () => ({
  ActionsDropdown: (props) => {
    dropdowns.value.push(props);
    return null;
  },
}));

const call = { uuid: 'call-uuid', state: 'active' } as any;

describe('CallProposalRolesSection', () => {
  it('describes each role: who may hold it, how many and whether it has a lead', () => {
    renderWithProviders(<CallProposalRolesSection call={call} />);
    expect(screen.getByText('Evaluator roles')).toBeInTheDocument();

    const lead = screen.getByTestId('row-lead');
    expect(lead).toHaveTextContent('Lead rapporteur');
    expect(lead).toHaveTextContent('Has a lead:Yes');
    expect(lead).toHaveTextContent('Panel members of the call');
    expect(lead).toHaveTextContent('Writes the consolidated report.');

    const external = screen.getByTestId('row-external');
    expect(external).toHaveTextContent('Any user');
    expect(external).toHaveTextContent('At least 2');
    expect(external).toHaveTextContent('Has a lead:No');
  });

  it('offers editing and removal, and only explains why on a read-only call', () => {
    dropdowns.value = [];
    renderWithProviders(<CallProposalRolesSection call={call} />);
    expect(dropdowns.value.every((props) => props.actions?.length === 2)).toBe(
      true,
    );

    dropdowns.value = [];
    renderWithProviders(
      <CallProposalRolesSection
        call={{ ...call, state: 'archived' }}
        isReadOnly
      />,
    );
    expect(dropdowns.value.length).toBeGreaterThan(0);
    for (const props of dropdowns.value) {
      expect(props.disabled).toBe(true);
      expect(props.tooltip).toBe('This call is archived and cannot be edited.');
    }
  });

  it('warns when the call cannot staff a role', () => {
    renderWithProviders(<CallProposalRolesSection call={call} />);
    expect(screen.getByTestId('row-lead')).toHaveTextContent(
      'Not enough people',
    );
    expect(screen.getByTestId('row-external')).toHaveTextContent('Ready');
  });

  it('tells which roles no enabled step uses, once the steps are read', () => {
    steps.value = undefined;
    renderWithProviders(<CallProposalRolesSection call={call} />);
    expect(screen.getByTestId('row-external')).not.toHaveTextContent('Ready');

    steps.value = [{ uuid: 'assign', assigns_roles: ['lead'] }];
    renderWithProviders(<CallProposalRolesSection call={call} />);
    expect(screen.getAllByTestId('row-external').at(-1)).toHaveTextContent(
      'Not used',
    );
    steps.value = [{ uuid: 'assign', assigns_roles: ['lead', 'external'] }];
  });

  it('names the steps using a role only when asked to', () => {
    renderWithProviders(<CallProposalRolesSection call={call} />);
    expect(screen.queryByText('Picked in')).toBeNull();
  });
});
