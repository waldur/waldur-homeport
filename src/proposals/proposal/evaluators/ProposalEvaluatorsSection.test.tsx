import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsContributionsList,
  proposalProposalsRoleAssignmentCandidatesList,
  proposalProposalsRoleAssignmentsList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import {
  contributionsOf,
  groupByRole,
  ProposalEvaluatorsSection,
} from './ProposalEvaluatorsSection';

// Render each table's rows, read through its fetchData as useTable would;
// the table chrome is not under test here.
vi.mock('waldur-table/src/useTable', () => ({
  useTable: (options) => ({
    fetch: vi.fn(),
    fetchData: options.fetchData,
    filter: options.filter,
  }),
}));

vi.mock('@/table/Table', () => ({
  default: ({ fetchData, filter, columns, rowActions, title }) => {
    const [rows, setRows] = useState([]);
    useEffect(() => {
      fetchData().then((result) => setRows(result.rows));
    }, [fetchData, filter]);
    return (
      <div data-testid="holders">
        {title}
        {rows.map((row) => (
          <div key={row.uuid} data-testid="holder">
            {columns.map((column, index) => (
              <span key={index}>{column.render({ row })}</span>
            ))}
            {rowActions ? <span data-testid="row-actions" /> : null}
          </div>
        ))}
      </div>
    );
  },
}));

const proposal = { uuid: 'proposal-uuid', state: 'in_review' } as any;

const lead = {
  uuid: 'lead-role',
  name: 'Lead rapporteur',
  min_holders: 1,
  max_holders: 1,
  allows_lead: true,
} as any;

const second = {
  uuid: 'second-role',
  name: 'Second rapporteur',
  min_holders: 2,
  max_holders: 2,
  allows_lead: false,
} as any;

const assignment = (values: any) => ({
  is_lead: false,
  user_email: null,
  coi_confirmation_required: false,
  coi_confirmed_at: null,
  coi_declaration_only: false,
  awaits_coi_confirmation: false,
  assigned_in_step_name: 'Rapporteur assignment',
  assigned_by_full_name: 'Manager',
  ...values,
});

const alice = assignment({
  uuid: 'a1',
  role_uuid: 'lead-role',
  role_name: 'Lead rapporteur',
  user_full_name: 'Alice',
  user_email: 'alice@example.com',
  is_lead: true,
});

// Another holder as a fellow holder sees them: no email, no conflict state.
const bob = assignment({
  uuid: 'b1',
  role_uuid: 'second-role',
  role_name: 'Second rapporteur',
  user_full_name: 'Bob',
  coi_confirmation_required: null,
  coi_declaration_only: null,
  awaits_coi_confirmation: null,
});

const section = (roleUuid: string) =>
  screen.findByTestId(`evaluator-role-${roleUuid}`);

describe('ProposalEvaluatorsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({} as any);
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [alice, bob],
    } as any);
  });

  it('shows one section per role, with what each still needs', async () => {
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead, second]}
        canManage
        changesAnyHolder
      />,
    );
    const leadSection = await section('lead-role');
    expect(
      within(leadSection).getByText('Lead rapporteur'),
    ).toBeInTheDocument();
    expect(await within(leadSection).findByText('Alice')).toBeInTheDocument();
    expect(
      within(leadSection).getByText('alice@example.com'),
    ).toBeInTheDocument();
    expect(within(leadSection).getByText('Complete')).toBeInTheDocument();

    const secondSection = await section('second-role');
    expect(await within(secondSection).findByText('Bob')).toBeInTheDocument();
    expect(
      within(secondSection).getByText('1 of 2 required'),
    ).toBeInTheDocument();
    expect(within(leadSection).queryByText('Bob')).not.toBeInTheDocument();

    // A manager acts on holders in each section, and assigns from the
    // header: one "Assign" menu naming each role.
    expect(within(secondSection).getAllByTestId('row-actions')).toHaveLength(1);
    const header = screen.getByTestId('evaluators-header');
    expect(within(header).queryByText(/required/)).not.toBeInTheDocument();
    await userEvent.click(
      within(header).getByRole('button', { name: /Assign/ }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Lead rapporteur' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('menuitem', { name: 'Second rapporteur' }),
    ).toBeInTheDocument();
  });

  it('names the lead in the role column, and the role for the others', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [
        alice,
        { ...alice, uuid: 'a2', user_full_name: 'Dan', is_lead: false },
      ],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[{ ...lead, name: 'Rapporteur', max_holders: 2 }]}
        canManage
        changesAnyHolder
      />,
    );
    const leadSection = await section('lead-role');
    await within(leadSection).findByText('Dan');
    expect(within(leadSection).getAllByText('Lead')).toHaveLength(1);
    // The table's title, and Dan's role.
    expect(within(leadSection).getAllByText('Rapporteur')).toHaveLength(2);
  });

  it("tells the call's managers which holder has no signed contract", async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [{ ...alice, awaits_expert_contract: true }, bob],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead, second]}
        canManage
        changesAnyHolder
      />,
    );
    const leadSection = await section('lead-role');
    expect(
      await within(leadSection).findByText('No signed contract: no access'),
    ).toBeInTheDocument();
    const secondSection = await section('second-role');
    expect(
      within(secondSection).queryByText('No signed contract: no access'),
    ).not.toBeInTheDocument();
  });

  it('tells a viewer who cannot manage the evaluators the same about another holder', async () => {
    // Staff or support without the call's update permission, or a manager
    // once the call is archived: they see the row, it is not theirs.
    vi.mocked(useUser).mockReturnValue({ uuid: 'support-uuid' } as any);
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [
        { ...alice, user_uuid: 'alice-uuid', awaits_expert_contract: true },
      ],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage={false}
        changesAnyHolder={false}
      />,
    );
    const leadSection = await section('lead-role');
    expect(
      await within(leadSection).findByText('No signed contract: no access'),
    ).toBeInTheDocument();
    expect(
      within(leadSection).queryByText('Waiting for your contract'),
    ).not.toBeInTheDocument();
  });

  it("lets a running step's completer manage only the roles it assigns", async () => {
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead, second]}
        canManage
        managedRoles={new Set(['second-role'.replace(/-/g, '')])}
        changesAnyHolder={false}
      />,
    );
    expect(
      await screen.findByRole('button', { name: 'Assign Second rapporteur' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Assign' })).toBeNull();
    const leadSection = await section('lead-role');
    await within(leadSection).findByText('Alice');
    expect(within(leadSection).queryByTestId('row-actions')).toBeNull();
    const secondSection = await section('second-role');
    await within(secondSection).findByText('Bob');
    expect(
      within(secondSection).getByTestId('row-actions'),
    ).toBeInTheDocument();
  });

  it('tells the holder on their own row that it waits for their contract', async () => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'alice-uuid' } as any);
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [
        { ...alice, user_uuid: 'alice-uuid', awaits_expert_contract: true },
      ],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage={false}
        changesAnyHolder={false}
      />,
    );
    const leadSection = await section('lead-role');
    expect(
      await within(leadSection).findByText('Waiting for your contract'),
    ).toBeInTheDocument();
  });

  it('assigns a single role from the header, folded or not, and counts it under its own heading', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [],
    } as any);
    const consensus = {
      uuid: 'consensus-role',
      name: 'Consensus expert',
      min_holders: 1,
      max_holders: 1,
      allows_lead: false,
    } as any;
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[consensus]}
        canManage
        changesAnyHolder
      />,
    );
    const header = await screen.findByTestId('evaluators-header');
    await userEvent.click(screen.getByRole('button', { name: /^Evaluators/ }));
    expect(screen.getByRole('button', { name: /^Evaluators/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(
      within(header).getByRole('button', { name: /Assign Consensus expert/ }),
    ).toBeVisible();
    // Said once, under the role's own heading.
    expect(within(header).queryByText(/required/)).not.toBeInTheDocument();
    expect(screen.getAllByText('0 of 1 required')).toHaveLength(1);
  });

  it('does not offer a role nobody on the proposal can hold yet, and says why', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [],
    } as any);
    // Held by the proposal's own reviewers: none before it is reviewed.
    vi.mocked(proposalProposalsRoleAssignmentCandidatesList).mockResolvedValue({
      data: [],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[
          {
            uuid: 'consensus-role',
            name: 'Consensus expert',
            eligible_from: 'proposal_reviewers',
            min_holders: 1,
            max_holders: 1,
            allows_lead: false,
          } as any,
        ]}
        canManage
        changesAnyHolder
      />,
    );
    // Disabled, its tooltip saying why.
    await vi.waitFor(() =>
      expect(
        within(screen.getByTestId('evaluators-header')).getByRole('button', {
          name: /Assign Consensus expert/,
        }),
      ).toBeDisabled(),
    );
  });

  it('assigns nobody once the proposal is decided, and says why', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={{ ...proposal, state: 'accepted' }}
        roles={[
          {
            uuid: 'rapporteur',
            name: 'Rapporteur',
            eligible_from: 'panel:member',
            min_holders: 1,
            max_holders: 2,
            allows_lead: true,
          } as any,
        ]}
        canManage
        changesAnyHolder
      />,
    );
    const assign = await within(
      await screen.findByTestId('evaluators-header'),
    ).findByRole('button', { name: /Assign Rapporteur/ });
    expect(assign).toBeDisabled();
    expect(assign).toHaveAccessibleDescription(
      'The proposal is no longer being evaluated.',
    );
    expect(
      proposalProposalsRoleAssignmentCandidatesList,
    ).not.toHaveBeenCalled();
  });

  it('shows a holder the roles they can see held, read only', async () => {
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[]}
        canManage={false}
        changesAnyHolder={false}
      />,
    );
    const secondSection = await section('second-role');
    expect(await within(secondSection).findByText('Bob')).toBeInTheDocument();
    expect(within(secondSection).queryByText('1 of 2 required')).toBeNull();
    expect(screen.queryByTestId('evaluators-header')).toBeNull();
    expect(screen.queryByRole('button', { name: /Assign/ })).toBeNull();
    expect(screen.queryByTestId('row-actions')).toBeNull();
  });

  it('says so in place when the viewer may not see the evaluators', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockRejectedValue({
      response: { status: 403 },
    });
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage={false}
        changesAnyHolder={false}
      />,
    );
    expect(
      await screen.findByText('You cannot see who evaluates this proposal.'),
    ).toBeInTheDocument();
  });
});

describe('ProposalEvaluatorsSection panel', () => {
  it('folds when its header is clicked', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage={false}
        changesAnyHolder={false}
      />,
    );
    const header = screen.getByRole('button', { name: /^Evaluators/ });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('ended assignments', () => {
  const carol = assignment({
    uuid: 'c1',
    created: '2026-12-01T09:00:00Z',
    role_uuid: 'lead-role',
    role_name: 'Lead rapporteur',
    user_uuid: 'carol',
    user_full_name: 'Carol',
    revoked_at: '2026-12-10T09:00:00Z',
    revoked_by_full_name: 'Manager',
    revoked_reason: 'Recused for a conflict of interest.',
  });
  const steps = [
    {
      uuid: 'instance',
      status: 'completed',
      contributor_proposal_role_uuid: 'lead-role',
    },
  ] as any;
  const slot = {
    uuid: 's1',
    proposal_step_uuid: 'instance',
    contributor_uuid: 'carol',
    status: 'declined',
    submitted_at: null,
  } as any;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({} as any);
    vi.mocked(proposalProposalsRoleAssignmentsList).mockImplementation(((
      options: any,
    ) =>
      Promise.resolve({
        data: options.query?.include_revoked ? [alice, carol] : [alice],
      })) as any);
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [slot],
    } as any);
  });

  it('shows them on demand, with who ended them, why and what they contributed', async () => {
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder
        workflowStates={steps}
      />,
    );
    const leadSection = await section('lead-role');
    expect(await within(leadSection).findByText('Alice')).toBeInTheDocument();
    expect(within(leadSection).queryByText('Carol')).toBeNull();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Show ended' }));
    expect(await within(leadSection).findByText('Carol')).toBeInTheDocument();
    expect(
      within(leadSection).getByText('Lead rapporteur: ended assignments'),
    ).toBeInTheDocument();
    expect(within(leadSection).getByText('Manager')).toBeInTheDocument();
    expect(
      within(leadSection).getByText('Recused for a conflict of interest.'),
    ).toBeInTheDocument();
    expect(await within(leadSection).findByText('Declined')).toBeVisible();
    // Someone gone does not count as holding the role.
    expect(within(leadSection).getByText('Complete')).toBeInTheDocument();
  });

  it('says so while they load', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsList).mockImplementation(((
      options: any,
    ) =>
      options.query?.include_revoked
        ? new Promise(() => {})
        : Promise.resolve({ data: [alice] })) as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder
      />,
    );
    const leadSection = await section('lead-role');
    await within(leadSection).findByText('Alice');
    expect(screen.queryByText('Loading...')).toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show ended' }));
    expect(await screen.findByText('Loading...')).toBeInTheDocument();
  });

  it('names each status when the role contributed to several steps', async () => {
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [
        { ...slot, step_name: 'Evaluation' },
        {
          ...slot,
          uuid: 's2',
          proposal_step_uuid: 'second',
          step_name: 'Report',
          status: 'submitted',
        },
      ],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder
        workflowStates={[...steps, { ...steps[0], uuid: 'second' }]}
      />,
    );
    await section('lead-role');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show ended' }));
    expect(await screen.findByText('Declined, Submitted')).toHaveAttribute(
      'title',
      'Evaluation: Declined, Report: Submitted',
    );
  });

  it('is not offered to an evaluator, even one who assigns others', async () => {
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder={false}
      />,
    );
    await section('lead-role');
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('credits each piece of work to the assignment it was done under', () => {
    const again = {
      ...carol,
      uuid: 'c2',
      created: '2026-12-12T09:00:00Z',
      revoked_at: null,
    };
    const roleSection = { rows: [again], ended: [carol] };
    const submitted = (submitted_at: string) => ({
      ...slot,
      status: 'submitted',
      submitted_at,
    });
    const of = (row: any, contribution: any) =>
      contributionsOf(row, roleSection, [contribution], steps).length;
    expect(of(carol, submitted('2026-12-15T09:00:00Z'))).toBe(0);
    expect(of(again, submitted('2026-12-15T09:00:00Z'))).toBe(1);
    expect(of(carol, submitted('2026-12-05T09:00:00Z'))).toBe(1);
    expect(of(again, submitted('2026-12-05T09:00:00Z'))).toBe(0);
    // Not submitted: only the latest assignment shows it.
    expect(of(carol, slot)).toBe(0);
    expect(of(again, slot)).toBe(1);
  });

  it("counts the completer's form of a step the role completes", () => {
    const completed = [
      {
        uuid: 'instance',
        status: 'completed',
        contributor_proposal_role_uuid: null,
        completer_proposal_role_uuid: 'lead-role',
      },
    ] as any;
    const roleSection = { rows: [], ended: [carol] };
    expect(contributionsOf(carol, roleSection, [slot], completed)).toHaveLength(
      1,
    );
    // Another role's step is not this role's work.
    expect(
      contributionsOf(
        carol,
        roleSection,
        [slot],
        [{ ...completed[0], completer_proposal_role_uuid: 'second-role' }],
      ),
    ).toHaveLength(0);
  });

  it("shows a completer's form on the ended row", async () => {
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [
        { ...slot, status: 'submitted', submitted_at: '2026-12-05T09:00:00Z' },
      ],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder
        workflowStates={[
          {
            uuid: 'instance',
            status: 'completed',
            contributor_proposal_role_uuid: null,
            completer_proposal_role_uuid: 'lead-role',
          } as any,
        ]}
      />,
    );
    await section('lead-role');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show ended' }));
    const leadSection = await section('lead-role');
    await within(leadSection).findByText('Carol');
    expect(await within(leadSection).findByText('Submitted')).toBeVisible();
  });

  it('shows on each row of someone ended twice only the work done under it', async () => {
    const carolAgain = {
      ...carol,
      uuid: 'c2',
      created: '2026-12-12T09:00:00Z',
      revoked_at: '2026-12-20T09:00:00Z',
      revoked_reason: 'Ended again.',
    };
    vi.mocked(proposalProposalsRoleAssignmentsList).mockImplementation(((
      options: any,
    ) =>
      Promise.resolve({
        data: options.query?.include_revoked
          ? [alice, carol, carolAgain]
          : [alice],
      })) as any);
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [
        { ...slot, status: 'submitted', submitted_at: '2026-12-05T09:00:00Z' },
        {
          ...slot,
          uuid: 's2',
          proposal_step_uuid: 'second',
          status: 'declined',
        },
      ],
    } as any);
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder
        workflowStates={[...steps, { ...steps[0], uuid: 'second' }]}
      />,
    );
    await section('lead-role');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show ended' }));
    const leadSection = await section('lead-role');
    await within(leadSection).findByText('Ended again.');
    await within(leadSection).findAllByText('Submitted');
    // Once each, never both on both rows.
    expect(within(leadSection).getAllByText('Submitted')).toHaveLength(1);
    expect(within(leadSection).getAllByText('Declined')).toHaveLength(1);
    const later = within(leadSection)
      .getAllByRole('row')
      .find((row) => within(row).queryByText('Ended again.'));
    expect(within(later).getByText('Declined')).toBeInTheDocument();
    expect(within(later).queryByText('Submitted')).toBeNull();
  });

  it('never asks for ended assignments when the toggle is not offered', async () => {
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder={false}
      />,
    );
    await within(await section('lead-role')).findByText('Alice');
    expect(proposalProposalsRoleAssignmentsList).toHaveBeenCalled();
    for (const [options] of vi.mocked(proposalProposalsRoleAssignmentsList).mock
      .calls) {
      expect((options as any).query?.include_revoked).toBeFalsy();
    }
    expect(proposalProposalsContributionsList).not.toHaveBeenCalled();
  });

  it('says so, with a retry, when the contributions cannot be read', async () => {
    vi.mocked(proposalProposalsContributionsList).mockRejectedValueOnce(
      new Error('boom'),
    );
    renderWithProviders(
      <ProposalEvaluatorsSection
        proposal={proposal}
        roles={[lead]}
        canManage
        changesAnyHolder
        workflowStates={steps}
      />,
    );
    await section('lead-role');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show ended' }));
    expect(
      await screen.findByText('Unable to load what they contributed.'),
    ).toBeInTheDocument();
    // Unknown is not "none": no contribution column while it is unread.
    expect(screen.queryByText('Contribution')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Reload/ }));
    expect(await screen.findByText('Declined')).toBeVisible();
  });
});

describe('groupByRole', () => {
  it('keeps the call roles in order, empty ones included, and adds roles only seen held', () => {
    const sections = groupByRole([lead], [bob, alice]);
    expect(sections.map((s) => [s.uuid, s.rows.map((r) => r.uuid)])).toEqual([
      ['lead-role', ['a1']],
      ['second-role', ['b1']],
    ]);
    expect(groupByRole([lead, second], [])[1].rows).toEqual([]);
  });
});
