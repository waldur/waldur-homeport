import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callReviewerPoolsList,
  externalLinksList,
  myAssignmentBatchesList,
  myAssignmentBatchesRetrieve,
  proposalExpertContractsList,
  proposalMyTasksList,
  proposalRoleAssignmentsList,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { ReportConflictDialog } from 'waldur-proposals';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { App } from './App';

const page = (data: unknown[]) =>
  ({
    data,
    response: { headers: new Headers({ 'x-result-count': `${data.length}` }) },
  }) as any;

const role = (uuid: string, proposal: string, call: string, extra = {}) => ({
  uuid,
  proposal_name: proposal,
  call_uuid: call,
  call_name: `Call ${call}`,
  role_name: 'Lead rapporteur',
  is_lead: true,
  awaits_coi_confirmation: true,
  proposal_state: 'submitted',
  coi_declaration_text: '',
  ...extra,
});

const task = (key: string, needed: string, extra = {}) => ({
  key,
  needed,
  needed_label: `Task ${key}`,
  detail: '',
  proposal_name: `Proposal ${key}`,
  call_uuid: 'regular',
  call_name: 'Call regular',
  round_uuid: 'r1',
  round_name: 'Cut-off 2027-03',
  step_name: 'Individual report',
  due_at: '2027-05-10T00:00:00Z',
  is_overdue: false,
  target: 'proposal',
  target_section: null,
  target_uuid: null,
  proposal_uuid: `p-${key}`,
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

describe('Expert workspace: Tasks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: {
        uuid: 'expert-1',
        is_staff: false,
        permissions: [],
        call_positions: ['evaluator_role'],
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('says so when nothing is waiting, and is not an error', async () => {
    renderApp();
    expect(await screen.findByText('Nothing is waiting for you')).toBeTruthy();
    expect(screen.queryByText('Could not load your tasks')).toBeNull();
  });

  it('asks for the user’s own roles, invitations, open batches and unsigned contracts', async () => {
    renderApp();
    await screen.findByText('Nothing is waiting for you');
    expect(
      vi.mocked(proposalRoleAssignmentsList).mock.calls[0][0].query,
    ).toMatchObject({ user_uuid: 'expert-1', is_active: true });
    expect(
      vi.mocked(callReviewerPoolsList).mock.calls[0][0].query,
    ).toMatchObject({ my_invitations: true, invitation_status: ['pending'] });
    expect(
      vi.mocked(myAssignmentBatchesList).mock.calls[0][0].query,
    ).toMatchObject({ status: ['sent'] });
    expect(
      vi.mocked(proposalExpertContractsList).mock.calls[0][0].query,
    ).toMatchObject({ user_uuid: 'expert-1', is_signed: false });
  });

  it('lists only the roles still to confirm, grouped by call', async () => {
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([
        role('a1', 'Wind farm wake modelling', 'regular'),
        role('a2', 'Confirmed one', 'regular', {
          awaits_coi_confirmation: false,
        }),
        role('a3', 'Turbulence closure learning', 'other', {
          is_lead: false,
          role_name: 'Second rapporteur',
        }),
      ]),
    );
    renderApp();
    await screen.findByText('Wind farm wake modelling');
    expect(
      screen
        .getAllByTestId('conflicts-group')
        .map((group) => group.textContent),
    ).toEqual(['Call regular', 'Call other']);
    expect(screen.queryByText('Confirmed one')).toBeNull();
    expect(screen.getByText('Second rapporteur')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'No conflict' })).toHaveLength(
      2,
    );
  });

  it('shows the team, their institutions and the resources asked for, as the API gives them', async () => {
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([
        role('a1', 'Wind farm wake modelling', 'regular', {
          conflict_check: {
            proposal_name: 'Wind farm wake modelling',
            project_summary: 'Wakes behind turbines.',
            applicants: [
              {
                full_name: 'Ann Lee',
                organization: 'University of Tartu',
                affiliations: ['staff'],
              },
              // The call shows its evaluators no more of this one.
              { full_name: null, organization: null, affiliations: null },
            ],
            requested_offerings: ['HPC cluster', 'Object storage'],
          },
        }),
        role('a2', 'Turbulence closure learning', 'regular', {
          conflict_check: null,
        }),
      ]),
    );
    renderApp();
    await screen.findByText('Wind farm wake modelling');
    expect(
      screen.getAllByTestId('conflict-team').map((line) => line.textContent),
    ).toEqual([
      'Team: Ann Lee — University of Tartu — staff; Applicant not shown',
    ]);
    expect(
      screen
        .getAllByTestId('conflict-resources')
        .map((line) => line.textContent),
    ).toEqual(['Requests: HPC cluster, Object storage']);
    // Nothing is fetched beyond the roles themselves.
    expect(proposalRoleAssignmentsList).toHaveBeenCalledTimes(1);
  });

  it('offers to report a conflict next to confirming none, and hands the dialog the queries to refresh', async () => {
    const user = userEvent.setup();
    const assignment = role('a1', 'Wind farm wake modelling', 'regular');
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([assignment]),
    );
    renderApp();
    await screen.findByText('Wind farm wake modelling');
    expect(
      screen
        .getAllByRole('button', { name: /Report a conflict|No conflict/ })
        .map((button) => button.textContent),
    ).toEqual(['Report a conflict', 'No conflict']);

    await user.click(screen.getByRole('button', { name: 'Report a conflict' }));
    // Only what the dialog is handed: the app's queries, which
    // useManagedMutation reads again before it closes the dialog, so the
    // reported role is gone by then. Submitting is not driven here.
    expect(useModal().openDialog).toHaveBeenCalledWith(ReportConflictDialog, {
      resolve: {
        assignment,
        invalidateQueries: [{ queryKey: ['expert-workspace'] }],
      },
      size: 'md',
    });
  });

  it('leaves out a role on a proposal no longer under evaluation', async () => {
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([
        role('a1', 'Wind farm wake modelling', 'regular', {
          proposal_state: 'canceled',
        }),
      ]),
    );
    renderApp();
    expect(await screen.findByText('Nothing is waiting for you')).toBeTruthy();
    expect(screen.queryByText('Wind farm wake modelling')).toBeNull();
  });

  it('says once that the call hides the team', async () => {
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([
        role('a1', 'Wind farm wake modelling', 'regular', {
          conflict_check: {
            applicants: [
              { full_name: null, organization: null, affiliations: null },
              { full_name: null, organization: null, affiliations: null },
            ],
            requested_offerings: [],
          },
        }),
      ]),
    );
    renderApp();
    expect((await screen.findByTestId('conflict-team')).textContent).toBe(
      'Team: not shown by the call',
    );
  });

  it('counts affiliations of either shape, and not blank ones, as shown', async () => {
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([
        role('a1', 'Wind farm wake modelling', 'regular', {
          conflict_check: {
            applicants: [
              { full_name: null, organization: null, affiliations: [''] },
            ],
            requested_offerings: [],
          },
        }),
        role('a2', 'Tidal array layout', 'regular', {
          conflict_check: {
            applicants: [
              {
                full_name: null,
                organization: null,
                affiliations: { eduPersonAffiliation: ['faculty'] },
              },
            ],
            requested_offerings: [],
          },
        }),
      ]),
    );
    renderApp();
    await screen.findByText('Tidal array layout');
    expect(
      screen.getAllByTestId('conflict-team').map((team) => team.textContent),
    ).toEqual(['Team: not shown by the call', 'Team: faculty']);
  });

  it('leaves out a role whose conflict is already reported', async () => {
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([
        role('a1', 'Wind farm wake modelling', 'regular', {
          has_standing_conflict: true,
        }),
      ]),
    );
    renderApp();
    expect(await screen.findByText('Nothing is waiting for you')).toBeTruthy();
    expect(screen.queryByText('Wind farm wake modelling')).toBeNull();
  });

  it('lists reports by call and cut-off, and counts the rest for the portal', async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        task('1', 'contribute'),
        task('2', 'review', {
          round_uuid: 'r2',
          round_name: 'Cut-off 2027-09',
        }),
        task('3', 'confirm_no_coi'),
        task('4', 'respond'),
      ]),
    );
    renderApp();
    await screen.findByText('Reports to write');
    expect(
      screen.getAllByTestId('reports-group').map((group) => group.textContent),
    ).toEqual([
      'Call regular · Cut-off 2027-03',
      'Call regular · Cut-off 2027-09',
    ]);
    // Confirming a conflict has a group of its own; responding is not an
    // expert's work.
    expect(screen.queryByText(/Task 3/)).toBeNull();
    expect(screen.queryByText(/Task 4/)).toBeNull();
    expect(screen.getByText(/Other tasks in the portal: 1,/)).toBeTruthy();
  });

  it('shows the pending proposals of an open assignment batch', async () => {
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({
      data: [{ uuid: 'batch-1' }],
    } as any);
    vi.mocked(myAssignmentBatchesRetrieve).mockResolvedValue({
      data: {
        uuid: 'batch-1',
        call_uuid: 'regular',
        call_name: 'Call regular',
        items: [
          {
            uuid: 'i1',
            proposal_name: 'Ocean mixing',
            status: 'pending',
            is_expired: false,
            expires_at: null,
          },
          {
            uuid: 'i2',
            proposal_name: 'Already accepted',
            status: 'accepted',
            is_expired: false,
            expires_at: null,
          },
        ],
      },
    } as any);
    renderApp();
    expect(await screen.findByText('Review Ocean mixing')).toBeTruthy();
    expect(screen.queryByText('Review Already accepted')).toBeNull();
  });

  it('counts no assignment past its deadline, as the page shows none', async () => {
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({
      data: [{ uuid: 'batch-1' }],
    } as any);
    vi.mocked(myAssignmentBatchesRetrieve).mockResolvedValue({
      data: {
        uuid: 'batch-1',
        call_uuid: 'regular',
        call_name: 'Call regular',
        items: [
          {
            uuid: 'i1',
            proposal_name: 'Expired already',
            status: 'pending',
            is_expired: true,
            expires_at: null,
          },
        ],
      },
    } as any);
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([task('1', 'contribute')]),
    );
    renderApp();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /^Tasks/ }).textContent,
      ).toMatch(/Tasks\D*1\D*$/),
    );
    expect(screen.queryByText('Review Expired already')).toBeNull();
  });

  it('lists a role waiting for its contract with the contracts, not as a conflict to confirm', async () => {
    vi.mocked(proposalExpertContractsList).mockResolvedValue(
      page([
        {
          uuid: 'k1',
          call: 'regular',
          call_name: 'Call regular',
          // A contract for every cut-off of the call.
          round: null,
          round_name: null,
          reference: 'EXP-1',
        },
      ]),
    );
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([
        role('a1', 'Wind farm wake modelling', 'regular'),
        role('c1', 'Contract-bound proposal', 'regular', {
          awaits_expert_contract: true,
          awaits_coi_confirmation: false,
        }),
        role('c2', 'Contract and conflict proposal', 'regular', {
          awaits_expert_contract: true,
        }),
      ]),
    );
    renderApp();
    await screen.findByText('Contract-bound proposal');
    // The contract and the roles waiting for it share one heading.
    expect(
      screen
        .getAllByTestId('contracts-group')
        .map((group) => group.textContent),
    ).toEqual(['Call regular']);
    expect(screen.getByText('Contract not signed yet')).toBeTruthy();
    // The signature alone opens one; the other then asks for the
    // confirmation, which is taken only once the contract is signed.
    expect(screen.getByText('Opens once your contract is signed')).toBeTruthy();
    expect(
      screen.getByText(
        'Opens once your contract is signed and you confirm no conflict of interest',
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'No conflict' })).toHaveLength(
      1,
    );
    // The contract and the conflict to confirm; the waiting roles are not
    // the user's to act on.
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /^Tasks/ }).textContent,
      ).toMatch(/\D2$/),
    );
  });

  it('counts the open work in the sidebar', async () => {
    vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(
      page([role('a1', 'Wind farm wake modelling', 'regular')]),
    );
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([task('1', 'contribute')]),
    );
    renderApp();
    await screen.findByText('Wind farm wake modelling');
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /^Tasks/ }).textContent,
      ).toContain('2'),
    );
  });
});
