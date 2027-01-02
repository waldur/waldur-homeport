import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callReviewerPoolsList,
  externalLinksList,
  myAssignmentBatchesList,
  myAssignmentBatchesRetrieve,
  proposalExpertAvailabilityAnswer,
  proposalExpertAvailabilityList,
  proposalExpertContractsList,
  proposalMyTasksList,
  proposalRoleAssignmentsList,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { AcceptAssignmentDialog, ReportConflictDialog } from 'waldur-proposals';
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

/** A step not started yet that the user's role will write for. */
const upcoming = (key: string, extra = {}) =>
  task(key, 'contribute', {
    key: `upcoming:${key}`,
    is_upcoming: true,
    waits_for: ['Individual reports'],
    step_name: 'Consolidated report',
    due_at: null,
    progress: null,
    role_name: 'Rapporteur',
    is_lead: true,
    ...extra,
  });

const round = (uuid: string, extra = {}) => ({
  round_uuid: uuid,
  round_name: `Cut-off ${uuid}`,
  round_cutoff_time: '2027-09-01T12:00:00Z',
  round_lifecycle_state: 'open',
  call_uuid: 'regular',
  call_name: 'Regular access 2027',
  user_uuid: 'expert-1',
  user_full_name: 'Expert One',
  panels: [],
  expert_answer: null,
  expert_note: '',
  expert_answered_at: null,
  office_decision: null,
  office_note: '',
  office_decided_at: null,
  office_decided_by_full_name: null,
  is_available: false,
  ...extra,
});

/** The rows of the report tables, header rows left out. */
const reportRows = () =>
  screen
    .getAllByRole('row')
    .filter((row) => !within(row).queryAllByRole('columnheader').length);

/** The sidebar's Tasks entry, with its count. */
const tasksNavText = () =>
  screen.getByRole('button', { name: /^Tasks/ }).textContent;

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
        agreement_date: '2026-01-01T00:00:00Z',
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
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(page([]));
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
    await screen.findByText('Reports to write or approve');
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

  it('asks for the declaration before accepting where the call requires it', async () => {
    const item = {
      uuid: 'i1',
      proposal_name: 'Ocean mixing',
      status: 'pending',
      is_expired: false,
      expires_at: null,
      coi_confirmation_required: true,
    };
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({
      data: [{ uuid: 'batch-1' }],
    } as any);
    vi.mocked(myAssignmentBatchesRetrieve).mockResolvedValue({
      data: {
        uuid: 'batch-1',
        call_uuid: 'regular',
        call_name: 'Call regular',
        items: [item],
      },
    } as any);
    renderApp();
    await screen.findByText('Review Ocean mixing');
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));

    expect(useModal().openDialog).toHaveBeenCalledWith(AcceptAssignmentDialog, {
      resolve: {
        item,
        callUuid: 'regular',
        invalidateQueries: [{ queryKey: ['expert-workspace'] }],
      },
      size: 'lg',
    });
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

  it('leaves out a contract whose call does not require one', async () => {
    vi.mocked(proposalExpertContractsList).mockResolvedValue(
      page([
        {
          uuid: 'k1',
          call: 'regular',
          call_name: 'Call regular',
          round: null,
          round_name: null,
          reference: 'EXP-1',
          call_requires_contract: false,
        },
        {
          uuid: 'k2',
          call: 'extreme',
          call_name: 'Call extreme',
          round: null,
          round_name: null,
          reference: 'EXP-2',
          call_requires_contract: true,
        },
      ]),
    );
    renderApp();
    await screen.findByText('Call extreme');
    expect(
      screen
        .getAllByTestId('contracts-group')
        .map((group) => group.textContent),
    ).toEqual(['Call extreme']);
    expect(screen.queryByText('Call regular')).toBeNull();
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
          call_requires_contract: true,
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
  it("shows the user's part and where each report stands, with the link to go on", async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        task('1', 'contribute', {
          proposal_slug: 'REG-27-03-001',
          call_step_uuid: 'cs-ind',
          role_name: 'Rapporteur',
          is_lead: true,
          progress: {
            status: 'draft',
            answered: 3,
            required: 5,
            last_saved_at: '2027-04-01T10:00:00Z',
          },
        }),
        task('2', 'contribute', {
          call_step_uuid: 'cs-ind',
          role_name: 'Rapporteur',
          is_lead: false,
          progress: {
            status: 'not_started',
            answered: 0,
            required: 5,
            last_saved_at: null,
          },
        }),
        // The backend's name already says lead: not marked twice.
        task('3', 'contribute', {
          call_step_uuid: 'cs-ind',
          role_name: 'Lead rapporteur',
          is_lead: true,
          progress: null,
        }),
        task('4', 'accept_delegation', {
          call_step_uuid: 'cs-ind',
          role_name: 'Rapporteur',
          is_lead: false,
        }),
      ]),
    );
    renderApp();
    await screen.findByText('Reports to write or approve');
    const [draft, notStarted, noForm, handedOver] = reportRows();

    expect(draft.textContent).toContain('REG-27-03-001');
    expect(within(draft).getByTestId('report-part-notes').textContent).toBe(
      'Rapporteur (lead)',
    );
    expect(within(draft).getByText('Draft saved')).toBeTruthy();
    expect(within(draft).getByText('3 of 5 answered')).toBeTruthy();
    expect(
      within(draft).getByRole('link', { name: 'Continue: Proposal 1' }),
    ).toBeTruthy();

    expect(
      within(notStarted).getByTestId('report-part-notes').textContent,
    ).toBe('Rapporteur');
    expect(within(notStarted).getByText('Not started')).toBeTruthy();
    expect(
      within(notStarted).getByRole('link', { name: 'Start: Proposal 2' }),
    ).toBeTruthy();

    expect(within(noForm).getByTestId('report-part-notes').textContent).toBe(
      'Lead rapporteur',
    );
    expect(
      within(noForm).getByRole('link', {
        name: 'Write the report: Proposal 3',
      }),
    ).toBeTruthy();
    expect(within(noForm).queryByText('Not started')).toBeNull();

    // A report handed over is taken over or handed back, whatever its form.
    expect(
      within(handedOver).getByTestId('report-part-notes').textContent,
    ).toBe('Task 4 · Rapporteur');
    expect(
      within(handedOver).getByRole('link', {
        name: 'Take over or hand back: Proposal 4',
      }),
    ).toBeTruthy();
  });

  it('asks for the steps coming up, lists them last and locked, and counts none', async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        task('1', 'contribute'),
        upcoming('2'),
        upcoming('3', { waits_for: [] }),
      ]),
    );
    renderApp();
    await screen.findByText('Reports to write or approve');
    expect(vi.mocked(proposalMyTasksList).mock.calls[0][0].query).toMatchObject(
      { include_upcoming: true },
    );

    const [open, waiting, notYet] = reportRows();
    expect(
      within(open).getByRole('link', {
        name: 'Write the report: Proposal 1',
      }),
    ).toBeTruthy();
    expect(
      within(waiting).getByText('Opens when Individual reports are in'),
    ).toBeTruthy();
    expect(within(notYet).getByText('Not started yet')).toBeTruthy();
    for (const row of [waiting, notYet]) {
      // Nothing to write yet: the proposal can be read, no more.
      expect(
        within(row)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Read the proposal']);
      // No deadline either.
      expect(row.textContent).not.toMatch(/2027|Overdue/);
    }
    // Each link names its proposal, as every row has the same ones.
    expect(
      within(waiting).getByRole('link', {
        name: 'Read the proposal: Proposal 2',
      }),
    ).toBeTruthy();
    // Only the open report is counted.
    await waitFor(() => expect(tasksNavText()).toMatch(/Tasks\D*1$/));
  });

  it('says nothing is waiting when only steps coming up are listed, and counts nothing', async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([upcoming('1')]));
    renderApp();
    expect(await screen.findByText('Nothing is waiting for you')).toBeTruthy();
    expect(
      screen.getByText('Opens when Individual reports are in'),
    ).toBeTruthy();
    expect(tasksNavText()).not.toMatch(/\d/);
  });

  it('asks for the availability of the soonest cut-off not answered, and saves the answer', async () => {
    const user = userEvent.setup();
    let answered = false;
    vi.mocked(proposalExpertAvailabilityList).mockImplementation((() =>
      Promise.resolve(
        page(
          answered
            ? [
                round('r1', { expert_answer: 'available' }),
                round('r2', { expert_answer: 'unavailable' }),
                round('r3', { office_decision: 'available' }),
              ]
            : [
                round('r1', { expert_answer: 'available' }),
                round('r2', { expert_note: 'Away in August' }),
                round('r3'),
              ],
        ),
      )) as any);
    vi.mocked(proposalExpertAvailabilityAnswer).mockImplementation((() => {
      answered = true;
      return Promise.resolve({
        data: round('r2', { expert_answer: 'unavailable' }),
      });
    }) as any);
    renderApp();
    const card = await screen.findByTestId('next-cutoff');
    expect(card.textContent).toContain(
      'Tell the peer-review office whether you can review for Cut-off r2 of Regular access 2027.',
    );
    expect(
      within(card)
        .getByRole('link', { name: 'Add a note on your profile' })
        .getAttribute('href'),
    ).toMatch(/\/profile\/#availability$/);

    await user.click(
      within(card).getByRole('button', { name: 'Not available' }),
    );
    expect(proposalExpertAvailabilityAnswer).toHaveBeenCalledWith({
      body: { round_uuid: 'r2', available: false, note: 'Away in August' },
    });
    // Read again: nothing is left to answer, so the card goes.
    await waitFor(() => expect(screen.queryByTestId('next-cutoff')).toBeNull());
    expect(await screen.findByText('Nothing is waiting for you')).toBeTruthy();
  });

  it('waits for the availability before saying nothing is waiting', async () => {
    // One answer for every read: the sidebar's panels read it too.
    let answer: (value: unknown) => void = () => undefined;
    const answered = new Promise((resolve) => {
      answer = resolve;
    });
    vi.mocked(proposalExpertAvailabilityList).mockReturnValue(answered as any);
    renderApp();
    await waitFor(() => expect(proposalMyTasksList).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByText('Nothing is waiting for you')).toBeNull();

    await act(() => {
      answer(page([round('r1')]));
      return answered;
    });
    expect(await screen.findByTestId('next-cutoff')).toBeTruthy();
    expect(screen.queryByText('Nothing is waiting for you')).toBeNull();
  });

  it('lets one answer at a time be sent, and both again once a save fails', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([round('r1')]),
    );
    let fail: (reason: unknown) => void = () => undefined;
    vi.mocked(proposalExpertAvailabilityAnswer).mockReturnValue(
      new Promise((_, reject) => {
        fail = reject;
      }) as any,
    );
    renderApp();
    const card = await screen.findByTestId('next-cutoff');
    const available = () =>
      within(card).getByRole('button', {
        name: /^Available/,
      }) as HTMLButtonElement;
    const unavailable = () =>
      within(card).getByRole('button', {
        name: /^Not available/,
      }) as HTMLButtonElement;

    await user.click(available());
    // The answer is being saved: neither can be sent meanwhile.
    await waitFor(() => expect(available().disabled).toBe(true));
    expect(unavailable().disabled).toBe(true);
    expect(unavailable().getAttribute('aria-describedby')).toBeTruthy();
    expect(proposalExpertAvailabilityAnswer).toHaveBeenCalledTimes(1);

    act(() => fail({ response: { status: 500 } }));
    // Not saved: the card stays, and either answer can be sent again.
    await waitFor(() => expect(available().disabled).toBe(false));
    expect(unavailable().disabled).toBe(false);
    expect(screen.getByTestId('next-cutoff')).toBeTruthy();
  });

  it('asks nothing about availability once every cut-off is answered or decided', async () => {
    vi.mocked(proposalExpertAvailabilityList).mockResolvedValue(
      page([
        round('r1', { expert_answer: 'unavailable' }),
        round('r2', { office_decision: 'available' }),
      ]),
    );
    renderApp();
    expect(await screen.findByText('Nothing is waiting for you')).toBeTruthy();
    await waitFor(() =>
      expect(proposalExpertAvailabilityList).toHaveBeenCalled(),
    );
    // Let the answer land before looking for the card.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByText('Next cut-off')).toBeNull();
    expect(screen.getByText('Nothing is waiting for you')).toBeTruthy();
  });
});
