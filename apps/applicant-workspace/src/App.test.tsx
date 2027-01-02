import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient } from 'waldur-api-client';
import {
  externalLinksList,
  proposalProposalsAwardedResourcesList,
  proposalProposalsCompleteWorkflowStep,
  proposalProposalsOfferingAssessmentsList,
  proposalProposalsWithdraw,
  proposalMyTasksList,
  proposalProposalsChecklistRetrieve,
  proposalProposalsList,
  proposalProposalsListUsersList,
  proposalProposalsResourcesList,
  proposalProposalsReleasedReportsList,
  proposalProposalsRetrieve,
  proposalProposalsStepChecklistRetrieve,
  proposalProposalsStepInputsList,
  proposalProposalsSubmitStepChecklistAnswers,
  proposalProposalsWorkflowStatesList,
  proposalPublicCallsCheckEligibilityRetrieve,
  proposalPublicCallsList,
  proposalPublicCallsRetrieve,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { CreateProposalDialog } from 'waldur-proposals';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { App } from './App';
import { proposalDraftKey } from './proposal/ProposalForm';
import { replace } from './router';

vi.mock('waldur-runtime-config', async (original) => ({
  ...(await original<object>()),
  fetchRuntimeConfig: vi.fn(),
}));

const page = (data: unknown[]) =>
  ({
    data,
    response: {
      headers: new Headers({
        'content-type': 'application/json',
        'x-result-count': `${data.length}`,
      }),
    },
  }) as any;

const task = (key: string, extra = {}) => ({
  key,
  needed: 'accept_award',
  needed_label: `Task ${key}`,
  proposal_uuid: `p-${key}`,
  proposal_name: `Proposal ${key}`,
  call_name: 'Regular access',
  due_at: null,
  target_section: null,
  view: 'applicant',
  ...extra,
});

const call = (extra = {}) => ({
  uuid: 'call-1',
  name: 'Regular access',
  customer_name: 'Office',
  description: '',
  state: 'active',
  rounds: [{ uuid: 'r1', status: 'open', cutoff_time: '2099-01-01T00:00:00Z' }],
  has_eligibility_restrictions: false,
  ...extra,
});

const proposal = (extra = {}) => ({
  uuid: 'p1',
  name: 'Quantum study',
  state: 'submitted',
  call_uuid: 'call-1',
  call_name: 'Regular access',
  round: { uuid: 'r1', name: 'Round 1' },
  change_requests: [],
  ...extra,
});

/** Puts the user on the proposal's team, as its manager. */
const joinTeam = () => {
  vi.mocked(rolesList).mockResolvedValue(
    page([
      {
        uuid: 'role-1',
        name: 'PROPOSAL.MANAGER',
        description: 'Proposal manager',
        content_type: 'proposal',
        is_active: true,
        permissions: ['PROPOSAL.MANAGE', 'PROPOSAL.UPDATE'],
      },
    ]),
  );
  vi.mocked(usersMeRetrieve).mockResolvedValue({
    data: {
      uuid: 'me',
      agreement_date: '2026-01-01T00:00:00Z',
      is_staff: false,
      permissions: [
        {
          role_name: 'PROPOSAL.MANAGER',
          scope_type: 'proposal',
          scope_uuid: 'p1',
        },
      ],
      micro_apps: { 'applicant-workspace': true },
    },
  } as any);
};

const openProposal = (extra = {}) => {
  vi.mocked(proposalProposalsRetrieve).mockResolvedValue({
    data: proposal(extra),
  } as any);
  renderApp('/proposals/p1/');
};

// The test setup mocks window.location, which the History API leaves alone.
const setUrl = (url: string) => {
  window.location.href = new URL(url, 'http://localhost/').href;
};

const renderApp = (path = '/') => {
  replace(path);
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
};

describe('Applicant workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const method of ['pushState', 'replaceState'] as const) {
      vi.spyOn(window.history, method).mockImplementation((_s, _t, url) =>
        setUrl(String(url)),
      );
    }
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: {
        uuid: 'me',
        agreement_date: '2026-01-01T00:00:00Z',
        is_staff: false,
        permissions: [],
        micro_apps: { 'applicant-workspace': true },
      },
    } as any);
    vi.mocked(externalLinksList).mockResolvedValue(page([]));
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([]));
    vi.mocked(proposalProposalsList).mockResolvedValue(page([]));
    vi.mocked(proposalPublicCallsList).mockResolvedValue(page([call()]));
    vi.mocked(fetchRuntimeConfig).mockResolvedValue({} as any);
    configureApiClient({ apiEndpoint: 'http://localhost:8080/' });
    vi.mocked(rolesList).mockResolvedValue(page([]));
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: call(),
    } as any);
    for (const list of [
      proposalProposalsListUsersList,
      proposalProposalsResourcesList,
      proposalProposalsWorkflowStatesList,
    ]) {
      vi.mocked(list).mockResolvedValue(page([]));
    }
  });

  afterEach(() => vi.restoreAllMocks());

  it('sends someone without a proposal to the open calls', async () => {
    renderApp();
    const empty = await screen.findByText(/You have no draft/);
    expect(empty).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Open calls' }));
    expect(await screen.findByText('Regular access')).toBeTruthy();
    expect(window.location.pathname).toBe('/calls/');
  });

  it("lists the applicant's own work only", async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([task('award'), task('decide', { view: 'call_team' })]),
    );
    renderApp();
    const link = await screen.findByRole('link', { name: 'Task award' });
    expect(link.getAttribute('href')).toMatch(/\/proposals\/p-award\/$/);
    expect(screen.queryByText('Task decide')).toBeNull();
    const queries = vi
      .mocked(proposalProposalsList)
      .mock.calls.map(([options]) => options.query);
    expect(queries.length).toBeGreaterThan(1);
    expect(queries.every((query) => query.as_role === 'applicant')).toBe(true);
  });

  it('starts a proposal in the open round of a call', async () => {
    renderApp('/calls/');
    const apply = await screen.findByRole('button', { name: 'Apply to call' });
    await waitFor(() =>
      expect((apply as HTMLButtonElement).disabled).toBe(false),
    );
    await userEvent.click(apply);
    const [dialog, options] = vi.mocked(useModal().openDialog).mock.calls[0];
    expect(dialog).toBe(CreateProposalDialog);
    expect((options as any).resolve).toMatchObject({
      call: { uuid: 'call-1' },
      round: { uuid: 'r1' },
    });
  });

  it('refuses an applicant the call does not accept, saying why', async () => {
    vi.mocked(proposalPublicCallsList).mockResolvedValue(
      page([call({ has_eligibility_restrictions: true })]),
    );
    vi.mocked(proposalPublicCallsCheckEligibilityRetrieve).mockResolvedValue({
      data: {
        is_eligible: false,
        restrictions: [],
        reasons: [
          { code: 'applicant_capacity', message: 'You hold 3 of 3 places.' },
        ],
      },
    } as any);
    renderApp('/calls/');
    const card = await screen.findByTestId('model-card');
    await waitFor(() =>
      expect(card.textContent).toContain('You hold 3 of 3 places.'),
    );
    expect(
      within(card).getByRole<HTMLButtonElement>('button', { name: /Apply/ })
        .disabled,
    ).toBe(true);
  });

  it('says so when the settings did not load', async () => {
    vi.mocked(fetchRuntimeConfig).mockRejectedValue(new Error('down'));
    renderApp('/calls/');
    expect(await screen.findByText(/Could not load the settings/)).toBeTruthy();
  });

  it('applies on the external site where the portal only lists calls', async () => {
    vi.mocked(fetchRuntimeConfig).mockResolvedValue({
      FEATURES: { marketplace: { call_only: true } },
    } as any);
    vi.mocked(proposalPublicCallsList).mockResolvedValue(
      page([
        call({ external_url: 'https://calls.example.org/' }),
        call({ uuid: 'call-2', name: 'No site' }),
      ]),
    );
    renderApp('/calls/');
    expect(await screen.findByText('No site')).toBeTruthy();
    // Only the call that names a site has somewhere to apply.
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Apply to call' }),
      ).toHaveLength(1),
    );
    const assign = vi
      .spyOn(window.location, 'assign')
      .mockImplementation(() => {});
    await userEvent.click(
      screen.getByRole('button', { name: 'Apply to call' }),
    );
    expect(assign).toHaveBeenCalledWith('https://calls.example.org/');
    expect(useModal().openDialog).not.toHaveBeenCalled();
  });

  it('opens what is done here on its own page of the proposal, the rest in the portal', async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        task('changes', { needed: 'submit_changes' }),
        task('respond', { needed: 'respond', phase: 'evaluation' }),
        // The response an extension asks for, after the award.
        task('extend', {
          needed: 'respond',
          phase: 'extension',
          target_section: 'step-response',
        }),
      ]),
    );
    renderApp();
    const changes = await screen.findByRole('link', { name: 'Task changes' });
    expect(changes.getAttribute('href')).toBe('/proposals/p-changes/');
    expect(
      screen.getByRole('link', { name: 'Task respond' }).getAttribute('href'),
    ).toBe('/proposals/p-respond/');
    expect(
      screen.getByRole('link', { name: 'Task extend' }).getAttribute('href'),
    ).toMatch(/\/proposals\/p-extend\/#step-response$/);
  });

  it('opens a draft in the form, to submit', async () => {
    joinTeam();
    openProposal({ state: 'draft' });
    // The phone's floating copy is in the page too.
    expect(
      await screen.findAllByRole('button', { name: /^Submit/ }),
    ).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: /Delete/ })).toBeTruthy();
  });

  describe('what is typed in a draft and not saved', () => {
    const key = proposalDraftKey('me', 'p1');
    const kept = () => JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
    const nameField = () =>
      screen.findByDisplayValue<HTMLInputElement>('Quantum study');

    beforeEach(() => {
      window.sessionStorage.clear();
      joinTeam();
      vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
        data: null,
      } as any);
    });

    it('is back after a reload, saying so', async () => {
      openProposal({ state: 'draft' });
      await userEvent.type(await nameField(), ' two');
      await waitFor(() =>
        expect(kept()).toEqual({
          name: {
            value: 'Quantum study two',
            saved: 'Quantum study',
            from: { value: 'Quantum study' },
          },
        }),
      );
      cleanup();
      openProposal({ state: 'draft' });
      const input =
        await screen.findByDisplayValue<HTMLInputElement>('Quantum study two');
      await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
      expect(input.value).toBe('Quantum study');
      expect(kept()).toBeNull();
    });

    it('gives way to what was saved elsewhere since', async () => {
      window.sessionStorage.setItem(
        key,
        JSON.stringify({ name: { value: 'Mine', saved: 'Older' } }),
      );
      openProposal({ state: 'draft' });
      const input = await nameField();
      expect(
        await screen.findByText(/changed and saved elsewhere since/),
      ).toBeTruthy();
      expect(input.value).toBe('Quantum study');
    });

    it('brings back an answer of a section not open', async () => {
      vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
        data: call({ compliance_checklist: 'c1' }),
      } as any);
      vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
        data: {
          checklist: { uuid: 'c1', name: 'Form' },
          completion: {},
          questions: [
            { uuid: 'q1', question_type: 'text_input', description: 'Aims' },
            { uuid: 'q2', question_type: 'file', description: 'Plan' },
          ],
        },
      } as any);
      const answer = { value: 'Mine', saved: null };
      window.sessionStorage.setItem(
        key,
        JSON.stringify({ compliance_q1: answer, compliance_q2: answer }),
      );
      openProposal({ state: 'draft' });
      await screen.findByText('Restored your answers not saved yet.');
      // A file is not kept.
      await waitFor(() =>
        expect(kept()).toEqual({
          compliance_q1: { ...answer, from: { value: null, modified: null } },
        }),
      );
    });

    it('is said to be kept when leaving the page', async () => {
      vi.mocked(useModal().confirm).mockRejectedValue(undefined);
      openProposal({ state: 'draft' });
      await userEvent.type(await nameField(), ' two');
      await userEvent.click(screen.getByRole('link', { name: 'My proposals' }));
      const [, body] = vi.mocked(useModal().confirm).mock.calls[0];
      expect(body).toContain('kept in this tab');
    });
  });

  it('shows a submitted proposal to read', async () => {
    joinTeam();
    openProposal();
    expect(await screen.findByText('On this page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  });

  describe('after submission', () => {
    const offering = {
      uuid: 'o1',
      offering_name: 'HPC Standard',
      components: [{ type: 'cpu', name: 'CPU', billing_type: 'limit' }],
    };
    const award = {
      uuid: 'a1',
      requested_resource: 'r1',
      requested_offering: offering,
      limits: { cpu: 5 },
      attributes: {},
    };
    const steps = (...rows: object[]) =>
      vi.mocked(proposalProposalsWorkflowStatesList).mockResolvedValue(
        page(
          rows.map((row, index) => ({
            uuid: `s${index}`,
            call_step_uuid: `cs${index}`,
            step: `step-${index}`,
            step_name: `Step ${index}`,
            ...row,
          })),
        ),
      );
    const decided = {
      is_allocation_decision: true,
      kind: 'decision',
      status: 'completed',
      outcome_reason: 'Less time than asked for.',
    };
    const awaitsAnswer = {
      kind: 'applicant_action',
      outcome_set: 'acceptance',
      status: 'active',
    };

    /** On the team, and not a manager of the proposal. */
    const joinAsMember = async () => {
      const { data } = await usersMeRetrieve();
      vi.mocked(usersMeRetrieve).mockResolvedValue({
        data: {
          ...data,
          permissions: [
            {
              role_name: 'PROPOSAL.MEMBER',
              scope_type: 'proposal',
              scope_uuid: 'p1',
            },
          ],
        },
      } as any);
      vi.mocked(rolesList).mockResolvedValue(
        page([
          {
            uuid: 'role-2',
            name: 'PROPOSAL.MEMBER',
            content_type: 'proposal',
            is_active: true,
            permissions: [],
          },
        ]),
      );
    };

    beforeEach(() => {
      joinTeam();
      vi.mocked(proposalProposalsReleasedReportsList).mockResolvedValue(
        page([]),
      );
      vi.mocked(proposalProposalsAwardedResourcesList).mockResolvedValue(
        page([award]),
      );
      vi.mocked(proposalProposalsOfferingAssessmentsList).mockResolvedValue(
        page([]),
      );
      vi.mocked(proposalProposalsResourcesList).mockResolvedValue(
        page([{ ...award, uuid: 'r1', limits: { cpu: 10 } }]),
      );
      vi.mocked(useModal().confirm).mockResolvedValue({ input: '' } as any);
    });

    it('accepts an award in the app, showing what it grants', async () => {
      steps(decided, awaitsAnswer);
      vi.mocked(proposalProposalsCompleteWorkflowStep).mockResolvedValue(
        {} as any,
      );
      openProposal({ state: 'in_review' });
      const accept = await screen.findByRole('button', {
        name: 'Accept award',
      });
      expect(
        await screen.findByText('The award differs from your request'),
      ).toBeTruthy();
      expect(screen.getByText('Less time than asked for.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Withdraw/ })).toBeNull();
      const tasksRead = vi.mocked(proposalMyTasksList).mock.calls.length;
      await userEvent.click(accept);
      await waitFor(() =>
        expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalledWith({
          path: { uuid: 'p1' },
          body: { step_uuid: 's1', outcome: 'accepted' },
        }),
      );
      // The sidebar's count of what waits goes down.
      await waitFor(() =>
        expect(
          vi.mocked(proposalMyTasksList).mock.calls.length,
        ).toBeGreaterThan(tasksRead),
      );
    });

    it('offers no answer to an award that did not load', async () => {
      steps(decided, awaitsAnswer);
      vi.mocked(proposalProposalsAwardedResourcesList).mockRejectedValue(
        new Error('down'),
      );
      openProposal({ state: 'in_review' });
      expect(await screen.findAllByText('Awarded resources')).not.toHaveLength(
        0,
      );
      expect(screen.queryByRole('button', { name: /award$/ })).toBeNull();
    });

    it('withdraws a proposal under evaluation', async () => {
      steps({ kind: 'decision', status: 'active' });
      vi.mocked(proposalProposalsWithdraw).mockResolvedValue({} as any);
      openProposal({ state: 'in_review' });
      await userEvent.click(
        await screen.findByRole('button', { name: 'Withdraw proposal' }),
      );
      await waitFor(() =>
        expect(proposalProposalsWithdraw).toHaveBeenCalledWith({
          path: { uuid: 'p1' },
          body: { reason: '' },
        }),
      );
    });

    it('does not ask for an award not released yet', async () => {
      steps({ ...decided, status: 'active', outcome_reason: '' });
      openProposal({ state: 'in_review' });
      await screen.findByRole('button', { name: 'Withdraw proposal' });
      expect(proposalProposalsAwardedResourcesList).not.toHaveBeenCalled();
      expect(screen.queryAllByText('Awarded resources')).toHaveLength(0);
    });

    it('lets a member who is no manager read and not answer', async () => {
      await joinAsMember();
      steps(decided, awaitsAnswer);
      openProposal({ state: 'in_review' });
      expect(await screen.findAllByText('Awarded resources')).not.toHaveLength(
        0,
      );
      expect(screen.queryByRole('button', { name: /award$/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Withdraw/ })).toBeNull();
    });

    describe('the response to reviews', () => {
      const response = {
        kind: 'applicant_action',
        outcome_set: 'submitted',
        allowed_outcomes: ['submitted'],
        status: 'active',
        input_step_uuids: [],
        step_name: 'Response to reviews',
        checklist_status: { has_checklist: true, unanswered_required_count: 0 },
      };

      beforeEach(() => {
        vi.mocked(proposalProposalsStepInputsList).mockResolvedValue(page([]));
        vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
          data: {
            questions: [
              {
                uuid: 'q1',
                description: 'Your reply',
                question_type: 'text_area',
                required: false,
                existing_answer: null,
              },
            ],
            completion: { is_completed: false, completion_percentage: 0 },
          },
        } as any);
        vi.mocked(
          proposalProposalsSubmitStepChecklistAnswers,
        ).mockResolvedValue({ data: {} } as any);
        vi.mocked(proposalProposalsCompleteWorkflowStep).mockResolvedValue(
          {} as any,
        );
      });

      it('is given in the app, with the answers typed', async () => {
        steps(response);
        openProposal({ state: 'in_review', created_by_uuid: 'me' });
        await userEvent.type(await screen.findByRole('textbox'), 'We agree.');
        await userEvent.click(
          screen.getByRole('button', { name: 'Submit response' }),
        );
        await waitFor(() =>
          expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalledWith({
            path: { uuid: 'p1' },
            body: { step_uuid: 's0', outcome: 'submitted' },
          }),
        );
        expect(
          proposalProposalsSubmitStepChecklistAnswers,
        ).toHaveBeenCalledWith(
          expect.objectContaining({
            body: [{ question_uuid: 'q1', answer_data: 'We agree.' }],
          }),
        );
      });

      it('asks before the page is left with answers not saved', async () => {
        vi.mocked(useModal().confirm).mockRejectedValue(undefined);
        steps(response);
        openProposal({ state: 'in_review', created_by_uuid: 'me' });
        await userEvent.type(await screen.findByRole('textbox'), 'We');
        await userEvent.click(
          screen.getAllByRole('link', { name: 'My proposals' })[0],
        );
        await waitFor(() =>
          expect(useModal().confirm).toHaveBeenCalledWith(
            'Unsaved changes',
            expect.anything(),
            expect.anything(),
          ),
        );
        expect(screen.getByRole('textbox')).toBeTruthy();
      });

      it('is left to the author by the other managers', async () => {
        steps(response);
        openProposal({ state: 'in_review', created_by_uuid: 'someone' });
        expect(
          await screen.findByText(
            "The proposal's applicant submits the response.",
          ),
        ).toBeTruthy();
        expect(screen.queryByRole('textbox')).toBeNull();
      });

      it('is read, not given, by a member who is no manager', async () => {
        await joinAsMember();
        steps(response);
        openProposal({ state: 'in_review' });
        expect(
          await screen.findByText(
            "The proposal's applicant submits the response.",
          ),
        ).toBeTruthy();
        expect(
          screen.queryByRole('button', { name: 'Submit response' }),
        ).toBeNull();
      });

      it('leaves the steps of an extension to the portal', async () => {
        steps({ ...response, run_uuid: 'run-1' });
        openProposal({ state: 'accepted' });
        await screen.findAllByText('Details overview');
        expect(screen.queryAllByText('Response to reviews')).toHaveLength(0);
      });
    });

    it('shows the reports released to the applicant', async () => {
      steps({ kind: 'decision', status: 'active' });
      vi.mocked(proposalProposalsReleasedReportsList).mockResolvedValue(
        page([
          {
            call_step_uuid: 'cs9',
            step_name: 'Final feedback',
            released_at: '2026-12-01T10:00:00Z',
            text: 'A strong proposal.',
            contributions: [],
          },
        ]),
      );
      openProposal({ state: 'in_review' });
      expect(await screen.findByText('A strong proposal.')).toBeTruthy();
    });

    it('leads from an accepted proposal to its project', async () => {
      steps(decided);
      openProposal({
        state: 'accepted',
        project: 'http://localhost:8080/api/projects/abc123/',
      });
      const link = await screen.findByRole('link', {
        name: /Open the project/,
      });
      expect(link.getAttribute('href')).toMatch(/\/projects\/abc123\/$/);
    });

    it('says why a proposal was rejected', async () => {
      steps({ ...decided, outcome: 'rejected' });
      vi.mocked(proposalProposalsAwardedResourcesList).mockResolvedValue(
        page([]),
      );
      openProposal({ state: 'rejected' });
      expect(await screen.findByText('Less time than asked for.')).toBeTruthy();
    });
  });

  it('keeps a draft of an archived call read-only', async () => {
    joinTeam();
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: call({ state: 'archived' }),
    } as any);
    openProposal({ state: 'draft' });
    expect(await screen.findByText('This call is archived')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  });

  it('sends someone who is not on the team to the portal', async () => {
    openProposal({ state: 'draft' });
    expect(
      await screen.findByText('You are not on the team of this proposal'),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: /Open in the portal/ })
        .getAttribute('href'),
    ).toMatch(/\/proposals\/p1\/$/);
    expect(screen.queryByRole('button', { name: /^Submit/ })).toBeNull();
  });

  it('says a proposal is not open to the user', async () => {
    vi.mocked(proposalProposalsRetrieve).mockRejectedValue({
      response: { status: 404 },
    });
    renderApp('/proposals/p1/');
    expect(await screen.findByText('Proposal not found')).toBeTruthy();
  });
});
