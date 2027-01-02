import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callReviewerPoolsList,
  externalLinksList,
  myAssignmentBatchesList,
  proposalExpertAvailabilityList,
  proposalExpertContractsList,
  proposalMyTasksList,
  proposalProposalsList,
  proposalProposalsRevokeRoleAssignment,
  proposalProposalsRoleAssignmentCandidatesList,
  proposalProposalsRoleAssignmentsList,
  proposalProposalsRoleAssignmentsSet,
  proposalProtectedCallsAssignmentSummaryRetrieve,
  proposalProtectedCallsProposalRolesList,
  proposalProtectedCallsWorkflowStepsList,
  proposalRoleAssignmentsList,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { App } from './App';

// The test environment's location is a mock the History API does not move:
// the page is chosen here instead.
const route = vi.hoisted(() => ({
  current: { page: 'tasks' } as {
    page: string;
    roundUuid?: string;
    panelUuid?: string;
  },
}));
vi.mock('./router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./router')>()),
  useRoute: () => route.current,
}));

const page = (data: unknown[]) =>
  ({
    data,
    response: { headers: new Headers({ 'x-result-count': `${data.length}` }) },
  }) as any;

const availability = (isChair: boolean) => ({
  round_uuid: 'r1',
  round_name: 'Cut-off 2027-03',
  round_cutoff_time: null,
  call_uuid: 'c1',
  call_name: 'Regular access 2027',
  panels: [{ uuid: 'p1', name: 'Physics', is_chair: isChair }],
});

const candidate = (uuid: string, name: string, extra = {}) => ({
  uuid,
  full_name: name,
  username: uuid,
  email: null,
  holds_role: false,
  holds_other_role: false,
  held_role_name: null,
  has_recorded_conflict: null,
  has_reviewer_profile: true,
  availability: 'available',
  availability_set_by_office: false,
  round_count: 2,
  round_lead_count: 1,
  round_second_count: 1,
  workload_limit: 6,
  workload_warning: false,
  expertise_match: 0.5,
  ...extra,
});

const renderApp = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Provider store={createTablesStore()}>
        <App />
      </Provider>
    </QueryClientProvider>,
  );

describe('Expert workspace: Panel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.current = { page: 'panels', roundUuid: 'r1', panelUuid: 'p1' };
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: {
        uuid: 'chair-1',
        agreement_date: '2026-01-01T00:00:00Z',
        full_name: 'Chair One',
        is_staff: false,
        permissions: [],
        call_positions: ['panel_chair'],
        micro_apps: { 'expert-workspace': true },
      },
    } as any);
    vi.mocked(rolesList).mockResolvedValue(page([]));
    vi.mocked(externalLinksList).mockResolvedValue(page([]));
    vi.mocked(proposalExpertContractsList).mockResolvedValue(page([]));
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(page([]));
    vi.mocked(callReviewerPoolsList).mockResolvedValue(page([]));
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({ data: [] } as any);
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([]));
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([availability(true)]),
    );
    vi.mocked(proposalProposalsList).mockResolvedValue(
      page([
        {
          uuid: 'prop-1',
          name: 'Wind farm wake modelling',
          slug: 'reg-2027-014',
          state: 'in_review',
          workflow_step: 'rapporteur-assignment',
        },
      ]),
    );
    vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: [
        {
          key: 'chair-assignment',
          kind: 'assignment',
          assigns_roles: ['chair'],
        },
        {
          key: 'rapporteur-assignment',
          kind: 'assignment',
          assigns_roles: ['rap'],
        },
      ],
    } as any);
    vi.mocked(
      proposalProtectedCallsAssignmentSummaryRetrieve,
    ).mockResolvedValue({
      data: {
        round_uuid: 'r1',
        round_name: 'Cut-off 2027-03',
        workload_limit: 6,
        experts: [
          {
            user_uuid: 'e1',
            full_name: 'Ada Lovelace',
            panel_uuid: 'p1',
            panel_name: 'Physics',
            is_chair: false,
            availability: 'available',
            availability_set_by_office: false,
            contract_state: 'sent',
            round_count: 1,
            round_lead_count: 1,
            round_second_count: 0,
            workload_limit: 6,
            workload_warning: false,
            holdings: [
              {
                proposal_uuid: 'prop-1',
                proposal_name: 'Wind farm wake modelling',
                proposal_slug: 'reg-2027-014',
                role_uuid: 'rap',
                role_name: 'Rapporteur',
                is_lead: true,
                approval_state: 'proposed',
                report_state: null,
                report_due_at: null,
              },
            ],
          },
        ],
        gaps: [
          {
            proposal_uuid: 'prop-1',
            proposal_name: 'Wind farm wake modelling',
            proposal_slug: 'reg-2027-014',
            panel_uuid: 'p1',
            panel_name: 'Physics',
            role_uuid: 'rap',
            role_name: 'Rapporteur',
            holders: 1,
            min_holders: 2,
            proposed: 1,
            missing_holders: 1,
            missing_lead: false,
          },
        ],
        pending_conflicts: null,
      },
    } as any);
    vi.mocked(proposalProtectedCallsProposalRolesList).mockResolvedValue({
      data: [
        {
          uuid: 'rap',
          name: 'Rapporteur',
          eligible_from: 'panel:member',
          min_holders: 2,
          max_holders: 2,
          allows_lead: true,
        },
        { uuid: 'chair', name: 'Chair', eligible_from: 'panel:chair' },
      ],
    } as any);
    vi.mocked(proposalProposalsRoleAssignmentsList).mockResolvedValue({
      data: [
        {
          uuid: 'as-1',
          role_uuid: 'rap',
          user_uuid: 'e1',
          user_full_name: 'Ada Lovelace',
          is_lead: true,
          is_active: true,
          revoked_at: null,
          approval_state: 'proposed',
          approval_reason: '',
        },
        {
          uuid: 'as-0',
          role_uuid: 'rap',
          user_uuid: 'e9',
          user_full_name: 'Rejected Expert',
          is_lead: false,
          is_active: false,
          revoked_at: '2027-03-02T00:00:00Z',
          approval_state: 'rejected',
          approval_reason: 'Co-author of the PI.',
          approval_decided_at: '2027-03-02T00:00:00Z',
          assigned_by_full_name: 'Chair One',
        },
        {
          // Ada's earlier pick, rejected; she holds the role again since.
          uuid: 'as-old',
          role_uuid: 'rap',
          user_uuid: 'e1',
          user_full_name: 'Ada Lovelace',
          is_lead: false,
          is_active: false,
          revoked_at: '2027-02-20T00:00:00Z',
          approval_state: 'rejected',
          approval_reason: 'Wrong panel.',
          approval_decided_at: '2027-02-20T00:00:00Z',
          assigned_by_full_name: 'Chair One',
        },
        {
          // Picked by someone else: no "your".
          uuid: 'as-other',
          role_uuid: 'rap',
          user_uuid: 'e8',
          user_full_name: 'Other Expert',
          is_lead: false,
          is_active: false,
          revoked_at: '2027-02-21T00:00:00Z',
          approval_state: 'rejected',
          approval_reason: '',
          approval_decided_at: '2027-02-21T00:00:00Z',
          assigned_by_full_name: 'Someone Else',
        },
      ],
    } as any);
    vi.mocked(proposalProposalsRoleAssignmentCandidatesList).mockResolvedValue({
      data: [
        candidate('e1', 'Ada Lovelace', { holds_role: true }),
        candidate('e2', 'Grace Hopper', { workload_warning: true }),
        candidate('e3', 'Conflicted Expert', {
          holds_other_role: true,
          held_role_name: 'Chair',
        }),
      ],
    } as any);
    vi.mocked(proposalProposalsRoleAssignmentsSet).mockResolvedValue({
      data: {},
    } as any);
    vi.mocked(proposalProposalsRevokeRoleAssignment).mockResolvedValue({
      data: {},
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('offers Panels to a chair, and lists the panel’s proposals with their picks', async () => {
    renderApp();
    const row = await screen.findByTestId('panel-proposal');
    expect(within(row).getByText('Wind farm wake modelling')).toBeTruthy();
    expect(within(row).getByText('Ada Lovelace')).toBeTruthy();
    expect(within(row).getByText('Waiting for approval')).toBeTruthy();
    expect(within(row).getByText('Rapporteur: 1 to pick')).toBeTruthy();
    const expert = screen.getByTestId('panel-expert');
    expect(within(expert).getByText('Contract not yet signed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Panels' })).toBeTruthy();
    expect(
      vi.mocked(proposalProposalsList).mock.calls[0][0].query,
    ).toMatchObject({ round_uuid: 'r1', panel_uuid: 'p1' });
    expect(
      vi.mocked(proposalProtectedCallsAssignmentSummaryRetrieve).mock
        .calls[0][0],
    ).toMatchObject({
      path: { uuid: 'c1' },
      query: { round_uuid: 'r1', panel_uuid: 'p1' },
    });
  });

  it('disables a candidate with a recorded conflict for the chair, and says why', async () => {
    vi.mocked(proposalProposalsRoleAssignmentCandidatesList).mockResolvedValue({
      data: [
        candidate('e1', 'Ada Lovelace', { holds_role: true }),
        candidate('e2', 'Grace Hopper', { has_recorded_conflict: false }),
        // A chair reads that a conflict stands, not its type or evidence.
        candidate('e5', 'Conflicted Expert', {
          has_recorded_conflict: true,
          conflict_type: null,
          conflict_reason: null,
        }),
      ],
    } as any);
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Pick rapporteurs' }),
    );
    const [, grace, conflicted] = await screen.findAllByTestId('candidate');
    expect(
      within(conflicted).getByTestId('candidate-refusal').textContent,
    ).toBe('A conflict of interest is recorded with this proposal.');
    for (const button of within(conflicted).getAllByRole('button')) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    expect(within(grace).queryByTestId('candidate-refusal')).toBeNull();
    expect(
      (within(grace).getByTestId('pick-second-e2') as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it('shows the chair’s own reports on a proposal, such as the final feedback', async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        {
          key: 'contribution:slot-1',
          needed: 'contribute',
          needed_label: 'Contribute',
          detail: '',
          view: 'participant',
          proposal_uuid: 'prop-1',
          proposal_name: 'Wind farm wake modelling',
          call_step_uuid: 'step-ff',
          step_name: 'Final feedback',
          due_at: '2027-05-01T00:00:00Z',
          is_overdue: true,
          target: 'proposal',
          target_section: null,
          target_uuid: null,
        },
        {
          // A proposal of another panel: not on this page.
          key: 'contribution:slot-2',
          needed: 'contribute',
          needed_label: 'Contribute',
          detail: '',
          proposal_uuid: 'prop-other',
          step_name: 'Final feedback',
          due_at: null,
          is_overdue: false,
          target: 'proposal',
        },
      ]),
    );
    renderApp();
    const task = await screen.findByTestId('panel-proposal-task');
    expect(screen.getAllByTestId('panel-proposal-task')).toHaveLength(1);
    const link = within(task).getByRole('link', {
      name: 'Contribute · Final feedback',
    });
    expect(link.getAttribute('href')).toMatch(/proposals\/prop-1\/#.*step-ff/);
    expect(within(task).getByText('Overdue')).toBeTruthy();
  });

  it('lists the proposals when the tasks cannot be read', async () => {
    vi.mocked(proposalMyTasksList).mockRejectedValue(new Error('down'));
    renderApp();
    await waitFor(() => expect(proposalMyTasksList).toHaveBeenCalled());
    // Let the rejected read settle before looking at the rows.
    await act(async () => {});
    expect(await screen.findByTestId('panel-proposal')).toBeTruthy();
    expect(screen.queryByTestId('panel-proposal-task')).toBeNull();
  });

  it('shows each candidate’s load, and why one cannot be picked', async () => {
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Pick rapporteurs' }),
    );
    const candidates = await screen.findAllByTestId('candidate');
    expect(candidates).toHaveLength(3);
    const [, grace, conflicted] = candidates;
    expect(
      within(grace).getByText('2 this cut-off (1 lead, 1 second); limit 6'),
    ).toBeTruthy();
    expect(within(grace).getByText('At the workload limit')).toBeTruthy();
    expect(within(grace).getByText('Expertise match 50%')).toBeTruthy();
    expect(
      within(conflicted).getByTestId('candidate-refusal').textContent,
    ).toBe('Already Chair on this proposal.');
    for (const button of within(conflicted).getAllByRole('button')) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
    expect(
      screen.getAllByTestId('rejected-pick').map((p) => p.textContent),
    ).toEqual([
      'Your pick of Rejected Expert was rejected: Co-author of the PI.',
      'The pick of Other Expert was rejected.',
    ]);
  });

  it('picks a second into the free place', async () => {
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Pick rapporteurs' }),
    );
    await userEvent.click(await screen.findByTestId('pick-second-e2'));
    await waitFor(() =>
      expect(proposalProposalsRoleAssignmentsSet).toHaveBeenCalledWith({
        path: { uuid: 'prop-1' },
        body: { role_uuid: 'rap', user_uuid: 'e2', is_lead: false },
      }),
    );
    expect(proposalProposalsRevokeRoleAssignment).not.toHaveBeenCalled();
  });

  it('reads the holders again when a replacing pick is refused after the withdrawal', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsSet).mockRejectedValue(
      new Error('A conflict of interest is recorded.'),
    );
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Pick rapporteurs' }),
    );
    const before = vi.mocked(proposalProposalsRoleAssignmentsList).mock.calls
      .length;
    await userEvent.click(await screen.findByTestId('pick-lead-e2'));
    await waitFor(() =>
      expect(proposalProposalsRevokeRoleAssignment).toHaveBeenCalledWith({
        path: { uuid: 'prop-1' },
        body: { assignment_uuid: 'as-1' },
      }),
    );
    await waitFor(() =>
      expect(
        vi.mocked(proposalProposalsRoleAssignmentsList).mock.calls.length,
      ).toBeGreaterThan(before),
    );
  });

  it('opens no picker before the proposal reaches the rapporteur assignment', async () => {
    vi.mocked(proposalProposalsList).mockResolvedValue(
      page([
        {
          uuid: 'prop-1',
          name: 'Wind farm wake modelling',
          slug: 'reg-2027-014',
          state: 'in_review',
          workflow_step: 'chair-assignment',
        },
      ]),
    );
    renderApp();
    const button = await screen.findByRole('button', {
      name: 'Pick rapporteurs',
      description:
        'Rapporteurs are picked while the proposal is at its rapporteur assignment step.',
    });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(
      proposalProposalsRoleAssignmentCandidatesList,
    ).not.toHaveBeenCalled();
  });

  it('says why the experts could not be loaded, as the API gives it', async () => {
    vi.mocked(proposalProposalsRoleAssignmentCandidatesList).mockRejectedValue(
      new Error('Only the completer of the running assignment step picks.'),
    );
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Pick rapporteurs' }),
    );
    expect(
      await screen.findByText(
        'Only the completer of the running assignment step picks.',
      ),
    ).toBeTruthy();
  });

  it('lets the other picks wait while one is saved', async () => {
    vi.mocked(proposalProposalsRoleAssignmentsSet).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    renderApp();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Pick rapporteurs' }),
    );
    const lead = () => screen.getByTestId('pick-lead-e2') as HTMLButtonElement;
    await screen.findByTestId('pick-lead-e2');
    expect(lead().disabled).toBe(false);
    await userEvent.click(screen.getByTestId('pick-second-e2'));
    // The button is drawn again with its tooltip: read it afresh.
    await waitFor(() => expect(lead().disabled).toBe(true));
    expect(
      screen.getByRole('button', {
        name: 'Lead',
        description: 'Another pick is being saved.',
      }),
    ).toBe(lead());
  });

  it('has no Panels entry for a user who chairs no panel', async () => {
    route.current = { page: 'tasks' };
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([availability(false)]),
    );
    renderApp();
    // A panel member not answered for the cut-off is asked on Tasks.
    await screen.findByText('Next cut-off');
    expect(screen.queryByRole('button', { name: 'Panels' })).toBeNull();
  });

  it('does not open a panel the user does not chair', async () => {
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([availability(false)]),
    );
    renderApp();
    expect(await screen.findByText('You do not chair this panel')).toBeTruthy();
    expect(proposalProposalsList).not.toHaveBeenCalled();
  });
});
