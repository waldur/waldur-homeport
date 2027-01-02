import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  callReviewerPoolsList,
  externalLinksList,
  myAssignmentBatchesList,
  proposalExpertContractsList,
  proposalMyTasksList,
  proposalProposalsAcceptContribution,
  proposalProposalsChecklistRetrieve,
  proposalProposalsContributionsList,
  proposalProposalsDeclineContribution,
  proposalProposalsReleasedReportsList,
  proposalProposalsResourcesList,
  proposalProposalsRetrieve,
  proposalProposalsStepChecklistResponsesList,
  proposalProposalsStepChecklistRetrieve,
  proposalProposalsStepInputsList,
  proposalProposalsSubmitContribution,
  proposalProposalsSubmitStepChecklistAnswers,
  proposalProposalsUploadStepChecklistAnswerFile,
  proposalProposalsWorkflowStatesList,
  proposalRoleAssignmentsList,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { stepChecklistQuery, SubmitContributionDialog } from 'waldur-proposals';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { App } from './App';
import { reportDraftKey } from './report/reportDraft';

const route = vi.hoisted(() => ({
  current: { page: 'tasks' } as { page: string; proposalUuid?: string },
}));
vi.mock('./router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./router')>()),
  useRoute: () => route.current,
}));

const P1 = '0a1b2c3d4e5f40718293a4b5c6d7e8f9';
const ME = 'expert-1';
const RAPPORTEUR = 'role-rapporteur';

// Who applied: a call that hides them keeps them off the page, the report
// panel included, whatever the answers' records carry.
const TEAM = { name: 'Mari Maasikas', email: 'mari.maasikas@example.org' };

const page = (data: unknown[]) =>
  ({
    data,
    response: { headers: new Headers({ 'x-result-count': `${data.length}` }) },
  }) as any;

const role = (extra = {}) => ({
  uuid: 'role-1',
  proposal_uuid: P1,
  proposal_name: 'Wind farm wake modelling',
  proposal_slug: 'reg-2027-014',
  call_uuid: 'regular',
  call_name: 'Regular access 2027',
  role_uuid: RAPPORTEUR,
  role_key: 'rapporteur',
  role_name: 'Rapporteur',
  is_lead: true,
  is_active: true,
  revoked_at: null,
  awaits_coi_confirmation: false,
  has_standing_conflict: false,
  coi_declaration_text: '',
  ...extra,
});

const proposal = {
  uuid: P1,
  slug: 'reg-2027-014',
  name: 'Wind farm wake modelling',
  description: '',
  project_summary: 'Wakes cost offshore farms a tenth of their yield.',
  call_uuid: 'regular',
  call_name: 'Regular access 2027',
  state: 'in_review',
  science_fields: [],
  supporting_documentation: [],
  created_by_name: '',
  applicant_full_name: '',
  applicant_email: '',
  applicant_organization: '',
  applicant_affiliations: [],
};

const stepRow = (extra = {}) => ({
  kind: 'assessment',
  status: 'pending',
  per_requested_offering: false,
  contributor_proposal_role_uuid: RAPPORTEUR,
  contributors_lead_only: false,
  contribution_outcomes: [],
  input_step_uuids: [],
  checklist_status: { has_checklist: true },
  discussion: null,
  step_description: '',
  ...extra,
});

const technical = stepRow({
  uuid: 's-tech',
  call_step_uuid: 'cs-tech',
  step_name: 'Technical assessment',
  status: 'completed',
  per_requested_offering: true,
  contributor_proposal_role_uuid: null,
  checklist_status: null,
});
const individual = (extra = {}) =>
  stepRow({
    uuid: 's-ind',
    call_step_uuid: 'cs-ind',
    step_name: 'Individual reports',
    status: 'active',
    input_step_uuids: ['cs-tech'],
    ...extra,
  });
const consolidated = (extra = {}) =>
  stepRow({
    uuid: 's-con',
    call_step_uuid: 'cs-con',
    step_name: 'Consolidated report',
    contributors_lead_only: true,
    input_step_uuids: ['cs-tech', 'cs-ind'],
    ...extra,
  });

const contribution = (extra = {}) => ({
  uuid: 'c-mine',
  proposal_step_uuid: 's-ind',
  call_step_uuid: 'cs-ind',
  step_name: 'Individual reports',
  is_per_offering: false,
  contributor_uuid: ME,
  contributor_full_name: 'Lead Rapporteur',
  delegate_uuid: null,
  status: 'pending',
  can_fill: true,
  submitted_at: null,
  comment: '',
  ...extra,
});

/** The individual report's form: the assessment written, a score not. */
const reportForm = (
  answers: { assessment?: string; score?: number } = {},
  // The rating's scale as step_checklist returns it.
  scale: Record<string, string | null> = {},
) => ({
  checklist: { name: 'Individual report' },
  completion: {
    is_completed: false,
    completion_percentage: 50,
    modified: '2027-04-20T10:00:00Z',
  },
  questions: [
    {
      uuid: 'q-assess',
      description: 'Assessment of the proposal',
      question_type: 'text_area',
      required: true,
      section: null,
      dependencies_info: null,
      existing_answer:
        answers.assessment === undefined
          ? null
          : {
              answer_data: answers.assessment,
              // The record of who answered: never drawn.
              user_name: TEAM.name,
              user_email: TEAM.email,
            },
    },
    {
      uuid: 'q-score',
      description: 'Score: Excellence',
      question_type: 'rating',
      required: true,
      min_value: '1',
      max_value: '5',
      step_value: null,
      ...scale,
      section: null,
      dependencies_info: null,
      existing_answer:
        answers.score === undefined ? null : { answer_data: answers.score },
    },
  ],
});

const individualReports = {
  step: individual({ status: 'completed' }),
  reviews: [],
  contributions: [
    contribution({
      status: 'submitted',
      submitted_at: '2027-04-21T00:00:00Z',
      comment: 'Lead: a clear advance over the state of the art.',
      answers: [],
    }),
    contribution({
      uuid: 'c-second',
      contributor_uuid: 'expert-2',
      contributor_full_name: 'Second Rapporteur',
      status: 'submitted',
      submitted_at: '2027-04-22T00:00:00Z',
      comment: 'Second: the methodology is sound.',
      answers: [],
    }),
  ],
};

const technicalOutputs = {
  step: technical,
  reviews: [],
  contributions: [
    {
      uuid: 'c-tech',
      is_per_offering: true,
      offering_name: 'CPU partition',
      comment: 'The code scales to 2,048 nodes.',
      answers: [],
    },
  ],
};

/** The client of the app last rendered. */
let queryClient: QueryClient;

/** The app, with a new query cache, or the one it had (an in-app return). */
const renderApp = (client?: QueryClient) => {
  queryClient =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  return render(
    <QueryClientProvider client={queryClient}>
      <Provider store={createTablesStore()}>
        <App />
      </Provider>
    </QueryClientProvider>,
  );
};

const given = ({
  steps,
  contributions,
  roles = [role()],
  form = reportForm({ assessment: 'Convincing validation plan.' }),
}: {
  steps: unknown[];
  contributions: unknown[];
  roles?: unknown[];
  form?: unknown;
}) => {
  vi.mocked(proposalRoleAssignmentsList).mockResolvedValue(page(roles));
  vi.mocked(proposalProposalsWorkflowStatesList).mockResolvedValue({
    data: steps,
  } as any);
  vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
    data: contributions,
  } as any);
  vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
    data: form,
  } as any);
};

/** The score checked on the report's rating, '' while none is. */
const checkedScore = (panel: HTMLElement) =>
  within(panel).queryByRole('radio', { checked: true })?.textContent ?? '';

const openProposal = () => {
  route.current = { page: 'proposals', proposalUuid: P1 };
  renderApp();
  return screen.findByTestId('report-panel');
};

describe('Expert workspace: writing a report', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(usersMeRetrieve).mockResolvedValue({
      data: {
        uuid: ME,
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
    vi.mocked(callReviewerPoolsList).mockResolvedValue(page([]));
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({ data: [] } as any);
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([]));
    vi.mocked(proposalProposalsRetrieve).mockResolvedValue({
      data: proposal,
    } as any);
    vi.mocked(proposalProposalsResourcesList).mockResolvedValue(page([]));
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: { questions: [] },
    } as any);
    vi.mocked(proposalProposalsReleasedReportsList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(proposalProposalsStepInputsList).mockImplementation(((options) =>
      Promise.resolve({
        data:
          options.query.step_uuid === 'cs-con'
            ? [technicalOutputs, individualReports]
            : [technicalOutputs],
      })) as any);
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockResolvedValue({
      data: {},
    } as any);
    vi.mocked(proposalProposalsSubmitContribution).mockResolvedValue({
      data: {},
    } as any);
    vi.mocked(proposalProposalsDeclineContribution).mockResolvedValue({
      data: {},
    } as any);
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.location.href = 'http://localhost/';
    route.current = { page: 'tasks' };
  });

  it('comes back to the saved draft and names what is missing', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByDisplayValue('Convincing validation plan.'),
    ).toBeTruthy();
    expect(within(panel).getByTestId('draft-saved').textContent).toMatch(
      /^Draft saved /,
    );
    expect(
      vi.mocked(proposalProposalsStepChecklistRetrieve).mock.calls[0][0].query,
    ).toMatchObject({ step_uuid: 'cs-ind', contribution_uuid: 'c-mine' });
    // The score is required and not given: Submit waits, and says why.
    expect(within(panel).getByTestId('report-progress').textContent).toBe(
      'Still to answer: Score: Excellence',
    );
    expect(
      (within(panel).getByRole('button', { name: 'Submit report' }) as any)
        .disabled,
    ).toBe(true);
  });

  it('saves a draft without submitting it', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    await user.click(within(panel).getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(proposalProposalsSubmitStepChecklistAnswers).toHaveBeenCalled(),
    );
    expect(
      vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mock.calls[0][0],
    ).toMatchObject({
      query: { step_uuid: 'cs-ind', contribution_uuid: 'c-mine' },
      body: [{ question_uuid: 'q-score', answer_data: 4 }],
    });
    expect(proposalProposalsSubmitContribution).not.toHaveBeenCalled();
  });

  describe('a draft of the answers not saved', () => {
    const mine = reportDraftKey(ME, P1, 'cs-ind', 'c-mine')!;
    const score = checkedScore;
    /** The page goes, as on back or a reload, and opens again. */
    const leaveAndComeBack = () => {
      cleanup();
      return openProposal();
    };

    it('brings back the answers when the user comes back, saying so', async () => {
      const user = userEvent.setup();
      window.location.href = `http://localhost/proposals/${P1}/`;
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      let panel = await openProposal();
      await user.click(await within(panel).findByRole('radio', { name: '4' }));
      panel = await leaveAndComeBack();
      await within(panel).findByRole('radiogroup');
      await waitFor(() => expect(score(panel)).toBe('4'));
      expect(
        within(panel).getByText('Restored your answers not saved yet.'),
      ).toBeTruthy();
      // Not saved yet: leaving asks again.
      await user.click(screen.getByRole('link', { name: 'Tasks' }));
      expect(
        vi
          .mocked(useModal().confirm)
          .mock.calls.some(([title]) => title === 'Unsaved changes'),
      ).toBe(true);
    });

    it('keeps the answers when the user leaves by a link', async () => {
      const user = userEvent.setup();
      vi.mocked(useModal().confirm).mockResolvedValue(undefined);
      window.location.href = `http://localhost/proposals/${P1}/`;
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      const panel = await openProposal();
      await user.click(await within(panel).findByRole('radio', { name: '4' }));
      // At once: no wait for the draft's own write.
      await user.click(screen.getByRole('link', { name: 'Tasks' }));
      expect(useModal().confirm).toHaveBeenCalled();
      cleanup();
      // With the saved answer it was typed over.
      expect(JSON.parse(window.sessionStorage.getItem(mine)!)).toEqual({
        'compliance_q-score': { value: 4, saved: null },
      });
    });

    it('drops the answers brought back on Discard', async () => {
      const user = userEvent.setup();
      window.sessionStorage.setItem(
        mine,
        JSON.stringify({ 'compliance_q-score': { value: 4, saved: null } }),
      );
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      const panel = await openProposal();
      await within(panel).findByRole('radiogroup');
      await waitFor(() => expect(score(panel)).toBe('4'));
      await user.click(within(panel).getByRole('button', { name: 'Discard' }));
      expect(score(panel)).toBe('');
      expect(
        within(panel).queryByText('Restored your answers not saved yet.'),
      ).toBeNull();
      await settled();
      expect(window.sessionStorage.getItem(mine)).toBeNull();
    });

    it('drops the draft once the answers are saved', async () => {
      const user = userEvent.setup();
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      const panel = await openProposal();
      await user.click(await within(panel).findByRole('radio', { name: '4' }));
      await waitFor(() =>
        expect(window.sessionStorage.getItem(mine)).not.toBeNull(),
      );
      await user.click(
        within(panel).getByRole('button', { name: 'Save draft' }),
      );
      await waitFor(() =>
        expect(window.sessionStorage.getItem(mine)).toBeNull(),
      );
    });

    it('keeps no draft of a report with no slot yet once its save makes the slot', async () => {
      const user = userEvent.setup();
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [],
      });
      vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockImplementation(
        () => {
          vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
            data: [contribution({ uuid: 'c-new' })],
          } as any);
          return Promise.resolve({ data: {} } as any);
        },
      );
      const blank = reportDraftKey(ME, P1, 'cs-ind')!;
      const panel = await openProposal();
      await user.click(await within(panel).findByRole('radio', { name: '4' }));
      await waitFor(() =>
        expect(window.sessionStorage.getItem(blank)).not.toBeNull(),
      );
      await user.click(
        within(panel).getByRole('button', { name: 'Save draft' }),
      );
      await waitFor(() =>
        expect(
          vi.mocked(proposalProposalsContributionsList).mock.calls.length,
        ).toBeGreaterThan(1),
      );
      await settled();
      await waitFor(() =>
        expect(window.sessionStorage.getItem(blank)).toBeNull(),
      );
    });

    const answer = (value: unknown, saved: unknown) => ({ value, saved });

    it('brings back only the answers not saved since, elsewhere', async () => {
      window.sessionStorage.setItem(
        mine,
        JSON.stringify({
          'compliance_q-score': answer(4, null),
          // Typed over an answer saved since, in another tab.
          'compliance_q-assess': answer('Mine', 'Weak plan.'),
        }),
      );
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      const panel = await openProposal();
      await within(panel).findByRole('radiogroup');
      await waitFor(() => expect(score(panel)).toBe('4'));
      expect(within(panel).getByRole('textbox').textContent).toBe(
        'Convincing validation plan.',
      );
      expect(
        within(panel).getByText(
          'Restored your answers not saved yet. Some were changed and saved elsewhere since, so those show the saved version.',
        ),
      ).toBeTruthy();
    });

    it('brings back nothing over answers read afresh on coming back, saved since', async () => {
      const user = userEvent.setup();
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      let panel = await openProposal();
      await user.click(await within(panel).findByRole('radio', { name: '4' }));
      await waitFor(() =>
        expect(window.sessionStorage.getItem(mine)).not.toBeNull(),
      );
      // Saved as 2 in another tab meanwhile; back in the app, its cache
      // still has the answers as they were.
      const cache = queryClient;
      cleanup();
      vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
        data: reportForm({
          assessment: 'Convincing validation plan.',
          score: 2,
        }),
      } as any);
      const reads = vi.mocked(proposalProposalsStepChecklistRetrieve).mock.calls
        .length;
      route.current = { page: 'proposals', proposalUuid: P1 };
      renderApp(cache);
      panel = await screen.findByTestId('report-panel');
      expect(
        await within(panel).findByText(
          'Your answers not saved yet were changed and saved elsewhere since, so the form shows the saved version.',
        ),
      ).toBeTruthy();
      expect(score(panel)).toBe('2');
      expect(
        vi.mocked(proposalProposalsStepChecklistRetrieve).mock.calls.length,
      ).toBeGreaterThan(reads);
    });

    it('takes over the draft of the blank report a file turned into its slot', async () => {
      const blank = reportDraftKey(ME, P1, 'cs-ind')!;
      window.sessionStorage.setItem(
        blank,
        JSON.stringify({ 'compliance_q-score': answer(4, null) }),
      );
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      const panel = await openProposal();
      await within(panel).findByRole('radiogroup');
      await waitFor(() => expect(score(panel)).toBe('4'));
      expect(
        within(panel).getByText('Restored your answers not saved yet.'),
      ).toBeTruthy();
      expect(window.sessionStorage.getItem(blank)).toBeNull();
    });

    it("drops the blank report's draft its slot's first save left behind", async () => {
      const blank = reportDraftKey(ME, P1, 'cs-ind')!;
      window.sessionStorage.setItem(
        blank,
        JSON.stringify({ 'compliance_q-score': answer(4, null) }),
      );
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution({ uuid: 'c-new' })],
        form: reportForm({
          assessment: 'Convincing validation plan.',
          score: 4,
        }),
      });
      const panel = await openProposal();
      await within(panel).findByRole('radiogroup');
      await settled();
      expect(
        within(panel).queryByText('Restored your answers not saved yet.'),
      ).toBeNull();
      expect(window.sessionStorage.getItem(blank)).toBeNull();
    });

    it("brings back no blank report's draft into a slot handed to the user", async () => {
      window.sessionStorage.setItem(
        reportDraftKey(ME, P1, 'cs-ind')!,
        JSON.stringify({ 'compliance_q-score': answer(4, null) }),
      );
      // A colleague's report, handed to the chair and taken over.
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [handedToChair()],
        roles: [role({ role_uuid: 'role-chair' })],
      });
      const panel = await openProposal();
      await within(panel).findByRole('radiogroup');
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      expect(score(panel)).toBe('');
      expect(
        within(panel).queryByText('Restored your answers not saved yet.'),
      ).toBeNull();
    });

    it('reads no form of a report handed to the user, not taken over yet', async () => {
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [],
        roles: [role({ role_uuid: 'role-chair' })],
      });
      vi.mocked(proposalProposalsContributionsList).mockImplementation(() => {
        // Read while it was the user's, before they handed it back.
        const query = stepChecklistQuery(P1, individual() as any, 'c-handed');
        queryClient.getQueryCache().build(queryClient, query);
        queryClient.setQueryData(query.queryKey, reportForm());
        return Promise.resolve({
          data: [handedToChair({ status: 'pending', can_accept: true })],
        }) as any;
      });
      const panel = await openProposal();
      expect(
        await within(panel).findByRole('button', { name: 'Accept' }),
      ).toBeTruthy();
      await settled();
      expect(proposalProposalsStepChecklistRetrieve).not.toHaveBeenCalled();
    });

    it("forgets other users' drafts as the app opens", async () => {
      const others = reportDraftKey('expert-2', P1, 'cs-ind', 'c-theirs')!;
      const own = reportDraftKey(ME, P1, 'cs-ind', 'c-elsewhere')!;
      window.sessionStorage.setItem(others, '{}');
      window.sessionStorage.setItem(own, '{}');
      given({ steps: [], contributions: [] });
      renderApp();
      await waitFor(() =>
        expect(window.sessionStorage.getItem(others)).toBeNull(),
      );
      expect(window.sessionStorage.getItem(own)).toBe('{}');
    });

    it('closes the question to leave when the browser goes back meanwhile', async () => {
      const user = userEvent.setup();
      window.location.href = `http://localhost/proposals/${P1}/`;
      vi.mocked(useModal().confirm).mockReturnValue(
        new Promise(() => undefined),
      );
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      const panel = await openProposal();
      await user.click(await within(panel).findByRole('radio', { name: '4' }));
      await user.click(screen.getByRole('link', { name: 'Tasks' }));
      expect(useModal().confirm).toHaveBeenCalled();
      act(() => {
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      expect(useModal().closeDialog).toHaveBeenCalledWith('HIDE_CONFIRM');
    });

    it('writes no draft once the report is handed back', async () => {
      const user = userEvent.setup();
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [handedToChair()],
        roles: [role({ role_uuid: 'role-chair' })],
      });
      // Handed back; the list read again a moment later.
      vi.mocked(proposalProposalsDeclineContribution).mockResolvedValue({
        data: handedToChair({ delegate_uuid: null, status: 'pending' }),
      } as any);
      const draft = reportDraftKey(ME, P1, 'cs-ind', 'c-handed')!;
      const panel = await openProposal();
      await user.click(
        await within(panel).findByRole('button', { name: 'Hand back' }),
      );
      await waitFor(() =>
        expect(proposalProposalsDeclineContribution).toHaveBeenCalled(),
      );
      await settled();
      await user.click(within(panel).getByRole('radio', { name: '4' }));
      await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
      cleanup();
      expect(window.sessionStorage.getItem(draft)).toBeNull();
    });

    it("never brings back another user's draft", async () => {
      window.sessionStorage.setItem(
        reportDraftKey('expert-2', P1, 'cs-ind', 'c-mine')!,
        JSON.stringify({ 'compliance_q-score': { value: 4, saved: null } }),
      );
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [contribution()],
      });
      const panel = await openProposal();
      await within(panel).findByRole('radiogroup');
      await settled();
      expect(score(panel)).toBe('');
      expect(
        within(panel).queryByText('Restored your answers not saved yet.'),
      ).toBeNull();
    });

    it('brings back nothing into a submitted report, and drops its draft', async () => {
      window.sessionStorage.setItem(
        mine,
        JSON.stringify({ 'compliance_q-score': { value: 4, saved: null } }),
      );
      given({
        steps: [technical, individual(), consolidated()],
        contributions: [
          contribution({ status: 'submitted', submitted_at: '2027-04-21' }),
        ],
        form: reportForm({ assessment: 'Convincing.', score: 3 }),
      });
      const panel = await openProposal();
      await within(panel).findByRole('radiogroup');
      await settled();
      expect(score(panel)).toBe('3');
      expect(
        within(panel).queryByText('Restored your answers not saved yet.'),
      ).toBeNull();
      expect(window.sessionStorage.getItem(mine)).toBeNull();
    });
  });

  it('saves the unsaved answers before it submits', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    const submit = within(panel).getByRole('button', { name: 'Submit report' });
    await waitFor(() => expect((submit as any).disabled).toBe(false));
    await user.click(submit);
    await waitFor(() =>
      expect(proposalProposalsSubmitContribution).toHaveBeenCalled(),
    );
    expect(
      vi.mocked(proposalProposalsSubmitContribution).mock.calls[0][0].body,
    ).toEqual({ contribution_uuid: 'c-mine' });
    // The answers first, then the submission.
    expect(
      vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mock
        .invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(proposalProposalsSubmitContribution).mock
        .invocationCallOrder[0],
    );
  });

  it('declines a report with the reason given', async () => {
    const user = userEvent.setup();
    vi.mocked(useModal().confirm).mockResolvedValueOnce({
      input: ' On leave until June ',
    });
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    await user.click(
      await within(panel).findByRole('button', { name: 'Decline' }),
    );
    await waitFor(() =>
      expect(proposalProposalsDeclineContribution).toHaveBeenCalled(),
    );
    expect(
      vi.mocked(proposalProposalsDeclineContribution).mock.calls[0][0].body,
    ).toEqual({ contribution_uuid: 'c-mine', comment: 'On leave until June' });
  });

  it('opens the consolidated report only once the individual reports are in', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByText(
        'The form opens once the reports are submitted. Waiting for: Individual reports.',
      ),
    ).toBeTruthy();
    // The individual report's Submit only: the consolidated one has no form.
    expect(
      within(panel).getAllByRole('button', { name: 'Submit report' }),
    ).toHaveLength(1);
  });

  it('shows the lead both individual reports above the consolidated form', async () => {
    given({
      steps: [
        technical,
        individual({ status: 'completed' }),
        consolidated({ status: 'active' }),
      ],
      contributions: [
        contribution({ status: 'submitted', can_fill: false }),
        contribution({
          uuid: 'c-con',
          proposal_step_uuid: 's-con',
          call_step_uuid: 'cs-con',
          is_lead: true,
        }),
      ],
      form: {
        checklist: { name: 'Consolidated report' },
        completion: { is_completed: false, completion_percentage: 0 },
        questions: [
          {
            uuid: 'q-cons',
            description: 'Consolidated report',
            question_type: 'text_area',
            required: true,
            existing_answer: null,
            section: null,
            dependencies_info: null,
          },
        ],
      },
    });
    const panel = await openProposal();
    const earlier = await within(panel).findByTestId('earlier-reports');
    expect(
      within(earlier).getByText(
        'Lead: a clear advance over the state of the art.',
      ),
    ).toBeTruthy();
    expect(
      within(earlier).getByText('Second: the methodology is sound.'),
    ).toBeTruthy();
    // The technical assessment is the tab's, not repeated in the panel.
    expect(
      within(earlier).queryByText('The code scales to 2,048 nodes.'),
    ).toBeNull();
    expect(
      vi
        .mocked(proposalProposalsStepInputsList)
        .mock.calls.some(([options]) => options.query.step_uuid === 'cs-con'),
    ).toBe(true);
  });

  it('never gives the second rapporteur a consolidated form', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
      roles: [role({ is_lead: false })],
    });
    const panel = await openProposal();
    expect(await within(panel).findByText('Individual reports')).toBeTruthy();
    expect(within(panel).queryByText('Consolidated report')).toBeNull();
  });

  it('shows a submitted report read-only', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [
        contribution({
          status: 'submitted',
          can_fill: false,
          submitted_at: '2027-04-21T00:00:00Z',
        }),
      ],
      form: reportForm({ assessment: 'Convincing validation plan.', score: 4 }),
    });
    const panel = await openProposal();
    expect(await within(panel).findByText('Submitted')).toBeTruthy();
    expect(
      within(panel).queryByRole('button', { name: 'Save draft' }),
    ).toBeNull();
    expect(
      within(panel).queryByRole('button', { name: 'Submit report' }),
    ).toBeNull();
  });

  it("never shows the applicant's identity in the report panel", async () => {
    given({
      steps: [technical, individual(), consolidated({ status: 'active' })],
      contributions: [
        contribution(),
        contribution({
          uuid: 'c-con',
          proposal_step_uuid: 's-con',
          call_step_uuid: 'cs-con',
        }),
      ],
    });
    const panel = await openProposal();
    await within(panel).findAllByDisplayValue('Convincing validation plan.');
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    const text = document.body.textContent ?? '';
    expect(text).toContain('Score: Excellence');
    expect(text).not.toContain(TEAM.name);
    expect(text).not.toContain(TEAM.email);
  });

  it('offers no Submit when the form does not load, and loads it again', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockRejectedValue({
      status: 500,
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByText('Unable to load the form.'),
    ).toBeTruthy();
    expect(
      within(panel).queryByRole('button', { name: 'Submit report' }),
    ).toBeNull();
    expect(within(panel).getByRole('button', { name: 'Decline' })).toBeTruthy();

    vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
      data: reportForm({ assessment: 'Convincing validation plan.' }),
    } as any);
    await user.click(within(panel).getByRole('button', { name: 'Try again' }));
    expect(
      await within(panel).findByRole('button', { name: 'Submit report' }),
    ).toBeTruthy();
  });

  it('waits for a file still uploading before it submits', async () => {
    const user = userEvent.setup();
    const form = reportForm({
      assessment: 'Convincing validation plan.',
      score: 4,
    });
    form.questions.push({
      uuid: 'q-file',
      description: 'Annex',
      question_type: 'file',
      required: false,
      allowed_file_types: ['.pdf'],
      section: null,
      dependencies_info: null,
      existing_answer: null,
    } as any);
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
      form,
    });
    vi.mocked(proposalProposalsUploadStepChecklistAnswerFile).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    const panel = await openProposal();
    const submit = await within(panel).findByRole('button', {
      name: 'Submit report',
    });
    expect((submit as any).disabled).toBe(false);
    await user.upload(
      within(panel).getByLabelText('Upload files'),
      new File(['%PDF-1.4'], 'annex.pdf', { type: 'application/pdf' }),
    );
    await waitFor(() =>
      expect(proposalProposalsUploadStepChecklistAnswerFile).toHaveBeenCalled(),
    );
    await waitFor(() =>
      expect(
        (
          within(panel).getByRole('button', {
            name: 'Submit report',
          }) as any
        ).disabled,
      ).toBe(true),
    );
  });

  it('asks before leaving the page with answers not saved', async () => {
    const user = userEvent.setup();
    vi.mocked(useModal().confirm).mockRejectedValue(undefined);
    window.location.href = `http://localhost/proposals/${P1}/`;
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));

    const unload = new Event('beforeunload', { cancelable: true });
    const returnValue = vi.fn();
    Object.defineProperty(unload, 'returnValue', { set: returnValue });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    // Older Safari asks only with it set.
    expect(returnValue).toHaveBeenCalledWith('');

    const pushState = vi.spyOn(window.history, 'pushState');
    await user.click(screen.getByRole('link', { name: 'Tasks' }));
    expect(useModal().confirm).toHaveBeenCalledWith(
      'Unsaved changes',
      expect.anything(),
      expect.anything(),
    );
    // Stay: the page is not left.
    await act(() => Promise.resolve());
    expect(pushState).not.toHaveBeenCalled();
  });

  it('refreshes the tasks once a report is submitted with its outcome', async () => {
    const user = userEvent.setup();
    given({
      steps: [
        technical,
        individual({ contribution_outcomes: ['positive', 'negative'] }),
        consolidated(),
      ],
      contributions: [contribution()],
      form: reportForm({ assessment: 'Convincing validation plan.', score: 4 }),
    });
    const panel = await openProposal();
    const submit = await within(panel).findByRole('button', {
      name: 'Submit report',
    });
    await user.click(submit);
    await waitFor(() => expect(useModal().openDialog).toHaveBeenCalled());
    const [dialog, props] = vi.mocked(useModal().openDialog).mock
      .calls[0] as any;
    expect(dialog).toBe(SubmitContributionDialog);
    expect(props.resolve.contribution.uuid).toBe('c-mine');
    const before = vi.mocked(proposalMyTasksList).mock.calls.length;
    act(() => props.resolve.refetch());
    await waitFor(() =>
      expect(vi.mocked(proposalMyTasksList).mock.calls.length).toBeGreaterThan(
        before,
      ),
    );
  });

  it('opens with a malformed address', async () => {
    window.location.href = `http://localhost/proposals/${P1}/#report-%E0%A4%A`;
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    expect(await within(panel).findByText('Individual reports')).toBeTruthy();
  });

  it('opens the form of a started step with no slot of the user yet', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [],
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    expect(
      vi.mocked(proposalProposalsStepChecklistRetrieve).mock.calls[0][0].query,
    ).not.toHaveProperty('contribution_uuid');
    expect(within(panel).queryByRole('button', { name: 'Decline' })).toBeNull();
    const submit = within(panel).getByRole('button', { name: 'Submit report' });
    await waitFor(() => expect((submit as any).disabled).toBe(false));
    await user.click(submit);
    await waitFor(() =>
      expect(proposalProposalsSubmitContribution).toHaveBeenCalled(),
    );
    expect(
      vi.mocked(proposalProposalsSubmitContribution).mock.calls[0][0].body,
    ).toEqual({ step_uuid: 'cs-ind' });
  });

  it('takes over, or hands back, a report handed to the user', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProposalsAcceptContribution).mockResolvedValue({
      data: {},
    } as any);
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [
        contribution({
          contributor_uuid: 'holder',
          delegate_uuid: ME,
          can_fill: false,
          can_accept: true,
        }),
      ],
      roles: [],
    });
    const panel = await openProposal();
    await user.click(
      await within(panel).findByRole('button', { name: 'Accept' }),
    );
    await waitFor(() =>
      expect(proposalProposalsAcceptContribution).toHaveBeenCalled(),
    );
    await user.click(within(panel).getByRole('button', { name: 'Hand back' }));
    await waitFor(() =>
      expect(proposalProposalsDeclineContribution).toHaveBeenCalled(),
    );
    // The backend keeps no reason from the person it was handed to.
    expect(
      vi.mocked(proposalProposalsDeclineContribution).mock.calls[0][0].body,
    ).toEqual({ contribution_uuid: 'c-mine', comment: '' });
    expect(vi.mocked(useModal().confirm).mock.calls[1][0]).toBe(
      'Hand the report back',
    );
  });

  it('offers to hand back, not decline, a report the user took over', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [
        contribution({
          contributor_uuid: 'holder',
          delegate_uuid: ME,
          status: 'accepted',
        }),
      ],
      roles: [],
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByRole('button', { name: 'Hand back' }),
    ).toBeTruthy();
    expect(within(panel).queryByRole('button', { name: 'Decline' })).toBeNull();
  });

  it('warns that declining loses the answers not saved, and waits for a submission', async () => {
    const user = userEvent.setup();
    vi.mocked(useModal().confirm).mockRejectedValue(undefined);
    vi.mocked(proposalProposalsSubmitContribution).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    await user.click(within(panel).getByRole('button', { name: 'Decline' }));
    const [, body] = vi.mocked(useModal().confirm).mock.calls[0];
    render(<>{body}</>);
    expect(
      screen.getByText('The answers not saved yet are lost.'),
    ).toBeTruthy();

    await user.click(
      within(panel).getByRole('button', { name: 'Submit report' }),
    );
    await waitFor(() =>
      expect(proposalProposalsSubmitContribution).toHaveBeenCalled(),
    );
    expect(
      (within(panel).getByRole('button', { name: 'Decline' }) as any).disabled,
    ).toBe(true);
  });

  it('waits for the reports of a step, not knowing they are in, where only its own is read', async () => {
    // A blind step: the user reads only their own report, submitted.
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution({ status: 'submitted', can_fill: false })],
      roles: [role({ is_lead: true })],
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByText(
        'The form opens once the reports are submitted. Waiting for: Individual reports.',
      ),
    ).toBeTruthy();
  });

  it('says a report waits for its input step to be completed once every report is in', async () => {
    given({
      // The backend's word, to whoever completes it.
      steps: [
        technical,
        individual({ ready_to_complete: true }),
        consolidated(),
      ],
      contributions: [
        contribution({ status: 'submitted', can_fill: false }),
        contribution({
          uuid: 'c-second',
          contributor_uuid: 'expert-2',
          status: 'submitted',
        }),
      ],
      roles: [role({ is_lead: true })],
    });
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        {
          key: 'complete-ind',
          needed: 'complete',
          needed_label: 'Complete the step',
          detail: '',
          proposal_uuid: P1,
          proposal_name: 'Wind farm wake modelling',
          call_uuid: 'regular',
          call_name: 'Regular access 2027',
          call_step_uuid: 'cs-ind',
          step_name: 'Individual reports',
          due_at: null,
          is_overdue: false,
          target: 'proposal',
          target_section: 'step-complete-cs-ind',
          target_uuid: null,
          view: null,
        },
      ]),
    );
    const panel = await openProposal();
    expect(
      await within(panel).findByText(
        'Every report of Individual reports is in. The form opens once the step is completed.',
        { exact: false },
      ),
    ).toBeTruthy();
    expect(
      within(panel)
        .getByRole('link', { name: 'Complete it in the portal' })
        .getAttribute('href'),
    ).toMatch(new RegExp(`/proposals/${P1}/#step-complete-cs-ind$`));
  });

  it('keeps the report a task opens in view while the page settles', async () => {
    const callbacks: Array<{ run: () => void; on: boolean }> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        entry: { run: () => void; on: boolean };
        constructor(run: () => void) {
          this.entry = { run, on: true };
          callbacks.push(this.entry);
        }
        observe() {}
        // The rating's radios watch their own size.
        unobserve() {}
        disconnect() {
          this.entry.on = false;
        }
      },
    );
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    window.location.href = `http://localhost/proposals/${P1}/#report-cs-con`;
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    await openProposal();
    await waitFor(() => expect(scrolled).toHaveBeenCalled());
    const settle = () =>
      callbacks.filter((item) => item.on).forEach((item) => item.run());
    const count = scrolled.mock.calls.length;
    settle();
    expect(scrolled.mock.calls.length).toBeGreaterThan(count);
    // The user scrolls: the page is theirs.
    window.dispatchEvent(new Event('wheel'));
    const after = scrolled.mock.calls.length;
    settle();
    expect(scrolled.mock.calls.length).toBe(after);
  });

  it("scores on the call's scale, as the form returns it", async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
      form: reportForm(
        {},
        { min_value: '0.00', max_value: '5.00', step_value: '0.50' },
      ),
    });
    const panel = await openProposal();
    const scale = await within(panel).findByRole('radiogroup', {
      name: 'Score: Excellence',
    });
    expect(
      within(scale)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual([
      '0',
      '0.5',
      '1',
      '1.5',
      '2',
      '2.5',
      '3',
      '3.5',
      '4',
      '4.5',
      '5',
    ]);
    await user.click(within(scale).getByRole('radio', { name: '4.5' }));
    await user.click(within(panel).getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(proposalProposalsSubmitStepChecklistAnswers).toHaveBeenCalled(),
    );
    expect(
      vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mock.calls[0][0],
    ).toMatchObject({
      body: [{ question_uuid: 'q-score', answer_data: 4.5 }],
    });
  });

  it("shows the backend's refusal of a score on its field", async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    // As DRF's ListSerializer sends it: the refused answers keyed by their
    // position in what was sent.
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockRejectedValue({
      status: 400,
      data: {
        '0': {
          non_field_errors: [
            'Score: Excellence: Enter a whole number between 1 and 5.',
          ],
        },
      },
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    await user.click(within(panel).getByRole('button', { name: 'Save draft' }));
    const scale = await within(panel).findByRole('radiogroup', {
      name: 'Score: Excellence',
    });
    await waitFor(() =>
      expect(scale.getAttribute('aria-invalid')).toBe('true'),
    );
    // The field's error, which the radio group is described by.
    const error = within(panel)
      .getAllByRole('alert')
      .find((alert) =>
        alert.textContent?.includes(
          'Score: Excellence: Enter a whole number between 1 and 5.',
        ),
      );
    expect(error?.id).toBeTruthy();
    expect((scale.getAttribute('aria-describedby') ?? '').split(' ')).toContain(
      error?.id,
    );
    expect(
      within(panel).getByText(
        'The answers were not saved: correct the answers marked.',
      ),
    ).toBeTruthy();
  });

  it('shows a score off the scale on its field, as one to correct', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
      // Saved before the scale was 1 to 5: shown as it is, not rounded.
      form: reportForm({ assessment: 'Convincing validation plan.', score: 7 }),
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByText('Must be between 1 and 5.'),
    ).toBeTruthy();
    expect(within(panel).getByTestId('rating-off-scale').textContent).toBe(
      'Score given: 7',
    );
    expect(checkedScore(panel)).toBe('');
    expect(within(panel).getByTestId('report-progress').textContent).toBe(
      'To correct: Score: Excellence',
    );
  });

  it('keeps a report with no slot yet in place while its first save submits it', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [],
    });
    // The save makes the slot: the contributions read after it have it.
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockImplementation(
      () => {
        vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
          data: [contribution({ uuid: 'c-new' })],
        } as any);
        return Promise.resolve({ data: {} } as any);
      },
    );
    vi.mocked(proposalProposalsSubmitContribution).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    await user.click(
      within(panel).getByRole('button', { name: 'Submit report' }),
    );
    await waitFor(() =>
      expect(proposalProposalsSubmitContribution).toHaveBeenCalled(),
    );
    await waitFor(() =>
      expect(
        vi.mocked(proposalProposalsContributionsList).mock.calls.length,
      ).toBeGreaterThan(1),
    );
    // Still the form it was submitted from, still submitting.
    expect(
      vi
        .mocked(proposalProposalsStepChecklistRetrieve)
        .mock.calls.some(([options]) => options.query.contribution_uuid),
    ).toBe(false);
    expect(
      (
        within(panel).getByRole('button', {
          name: 'Submit report',
        }) as any
      ).disabled,
    ).toBe(true);
  });

  it('says so when the report to submit with its outcome is not found', async () => {
    const user = userEvent.setup();
    given({
      steps: [
        technical,
        individual({ contribution_outcomes: ['positive', 'negative'] }),
        consolidated(),
      ],
      contributions: [],
      form: reportForm({ assessment: 'Convincing validation plan.', score: 4 }),
    });
    const panel = await openProposal();
    await user.click(
      await within(panel).findByRole('button', { name: 'Submit report' }),
    );
    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        'Your answers are saved, but the report to submit was not found. Reload the page and submit it again.',
      ),
    );
    expect(useModal().openDialog).not.toHaveBeenCalled();
  });

  it('opens no blank form from a task left over for a slot handed back', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      // Handed back: its holder's again, handed to no one.
      contributions: [
        contribution({
          uuid: 'c-handed-back',
          contributor_uuid: 'expert-2',
          delegate_uuid: null,
        }),
      ],
      roles: [],
    });
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        {
          key: 'contribution:c-handed-back',
          needed: 'contribute',
          needed_label: 'Write your report',
          detail: '',
          proposal_uuid: P1,
          proposal_name: 'Wind farm wake modelling',
          call_uuid: 'regular',
          call_name: 'Regular access 2027',
          call_step_uuid: 'cs-ind',
          step_name: 'Individual reports',
          offering_uuid: null,
          due_at: null,
          is_overdue: false,
          target: 'proposal',
          target_section: null,
          target_uuid: null,
          view: null,
        },
      ]),
    );
    route.current = { page: 'proposals', proposalUuid: P1 };
    renderApp();
    expect(await screen.findByText('Wind farm wake modelling')).toBeTruthy();
    await waitFor(() =>
      expect(proposalProposalsContributionsList).toHaveBeenCalled(),
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByTestId('report-panel')).toBeNull();
    expect(proposalProposalsStepChecklistRetrieve).not.toHaveBeenCalled();
  });

  it('links a report handed to the user to its panel', async () => {
    given({ steps: [], contributions: [] });
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        {
          key: 'contribution:c-mine',
          needed: 'accept_delegation',
          needed_label: 'Accept the handed-on contribution',
          detail: '',
          proposal_uuid: P1,
          proposal_name: 'Wind farm wake modelling',
          call_uuid: 'regular',
          call_name: 'Regular access 2027',
          call_step_uuid: 'cs-ind',
          step_name: 'Individual reports',
          offering_uuid: null,
          due_at: null,
          is_overdue: false,
          target: 'proposal',
          target_section: 'step-contributions-cs-ind',
          target_uuid: null,
          view: null,
        },
      ]),
    );
    route.current = { page: 'tasks' };
    renderApp();
    const link = await screen.findByRole('link', {
      name: 'Take over or hand back: Wind farm wake modelling',
    });
    expect(link.getAttribute('href')).toBe(
      `/proposals/${P1}/#report-cs-ind-c-mine`,
    );
  });

  /** Lets the page settle: every query answered, every effect run. */
  const settled = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  it("leaves a review's slot to the review", async () => {
    given({
      steps: [
        technical,
        individual({ contributor_proposal_role_uuid: 'role-reviewer' }),
        consolidated({ contributor_proposal_role_uuid: 'role-reviewer' }),
      ],
      contributions: [
        contribution({ review_uuid: 'review-1', status: 'accepted' }),
      ],
    });
    route.current = { page: 'proposals', proposalUuid: P1 };
    renderApp();
    expect(await screen.findByText('Wind farm wake modelling')).toBeTruthy();
    await waitFor(() =>
      expect(proposalProposalsContributionsList).toHaveBeenCalled(),
    );
    await settled();
    expect(screen.queryByTestId('report-panel')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit report' })).toBeNull();
    expect(proposalProposalsStepChecklistRetrieve).not.toHaveBeenCalled();
  });

  it('gives each report of a step its own card, which a link opens', async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.id || `step ${this.getAttribute('data-report-step')}`);
    };
    window.location.href = `http://localhost/proposals/${P1}/#report-cs-ind-c-handed`;
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [
        contribution(),
        contribution({
          uuid: 'c-handed',
          contributor_uuid: 'expert-2',
          delegate_uuid: ME,
          can_accept: true,
        }),
      ],
    });
    const panel = await openProposal();
    expect(await within(panel).findByTestId('handed-to-you')).toBeTruthy();
    expect(
      await within(panel).findByRole('button', { name: 'Submit report' }),
    ).toBeTruthy();
    await waitFor(() => expect(scrolled).toContain('report-cs-ind-c-handed'));

    // A link to the step opens its first card.
    scrolled.length = 0;
    window.location.href = `http://localhost/proposals/${P1}/#report-cs-ind`;
    cleanup();
    renderApp();
    await waitFor(() => expect(scrolled).toContain('step cs-ind'));

    // So does a link to a report of the step no longer there.
    scrolled.length = 0;
    window.location.href = `http://localhost/proposals/${P1}/#report-cs-ind-c-gone`;
    cleanup();
    renderApp();
    await waitFor(() => expect(scrolled).toContain('step cs-ind'));
  });

  it('keeps a report with no slot yet, and its answers, when the tasks name the slot an upload made', async () => {
    const user = userEvent.setup();
    const contributeTask = (key: string) => ({
      key,
      needed: 'contribute',
      needed_label: 'Write your report',
      detail: '',
      proposal_uuid: P1,
      proposal_name: 'Wind farm wake modelling',
      call_uuid: 'regular',
      call_name: 'Regular access 2027',
      call_step_uuid: 'cs-ind',
      step_name: 'Individual reports',
      offering_uuid: null,
      due_at: null,
      is_overdue: false,
      target: 'proposal',
      target_section: null,
      target_uuid: null,
      view: null,
    });
    // A call role's contributor: only the tasks say the step is theirs.
    given({
      steps: [
        technical,
        individual({ contributor_proposal_role_uuid: null }),
        consolidated(),
      ],
      contributions: [],
      roles: [],
    });
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([contributeTask('step:s-ind:contribute')]),
    );
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    // Their slot is made meanwhile: the tasks name it, the contributions
    // read do not hold it yet.
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([contributeTask('contribution:c-new')]),
    );
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() =>
      expect(vi.mocked(proposalMyTasksList).mock.calls.length).toBeGreaterThan(
        1,
      ),
    );
    await settled();
    expect(checkedScore(panel)).toBe('4');
  });

  /** The user leaves the tab and comes back to it. */
  const comeBack = () =>
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

  it('follows the steps when the user comes back to the tab', async () => {
    const lead = {
      steps: [technical, individual(), consolidated()],
      contributions: [
        contribution({ status: 'submitted', can_fill: false }),
        contribution({
          uuid: 'c-second',
          contributor_uuid: 'expert-2',
          status: 'submitted',
        }),
      ],
      roles: [role({ is_lead: true })],
    };
    given(lead);
    const panel = await openProposal();
    expect(
      await within(panel).findByText('Waiting for: Individual reports', {
        exact: false,
      }),
    ).toBeTruthy();
    given({
      ...lead,
      steps: [
        technical,
        individual({ ready_to_complete: true }),
        consolidated(),
      ],
    });
    comeBack();
    expect(
      await within(panel).findByText(
        'Every report of Individual reports is in.',
        { exact: false },
      ),
    ).toBeTruthy();
  });

  it('keeps a form with answers not saved as the reports are read on coming back', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    const reads = vi.mocked(proposalProposalsContributionsList).mock.calls
      .length;
    const forms = vi.mocked(proposalProposalsStepChecklistRetrieve).mock.calls
      .length;
    // The call team withdraws it meanwhile.
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [contribution({ status: 'withdrawn' })],
    } as any);
    comeBack();
    await waitFor(() =>
      expect(
        vi.mocked(proposalProposalsContributionsList).mock.calls.length,
      ).toBeGreaterThan(reads),
    );
    await settled();
    expect(checkedScore(panel)).toBe('4');
    // The form itself is not read again over the answers.
    expect(
      vi.mocked(proposalProposalsStepChecklistRetrieve).mock.calls.length,
    ).toBe(forms);
  });

  it('keeps a form with answers not saved when its report is gone from the list', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    // The call team withdraws it meanwhile.
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [contribution({ status: 'withdrawn' })],
    } as any);
    await act(() =>
      queryClient.invalidateQueries({ queryKey: ['ProposalContributions'] }),
    );
    await settled();
    expect(checkedScore(panel)).toBe('4');
  });

  it('says so when the reports cannot be read, and opens no blank form', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [],
    });
    vi.mocked(proposalProposalsContributionsList).mockRejectedValue(
      new Error('Bad gateway'),
    );
    route.current = { page: 'proposals', proposalUuid: P1 };
    renderApp();
    expect(await screen.findByText('Could not load your reports')).toBeTruthy();
    expect(screen.queryByTestId('report-panel')).toBeNull();
    expect(proposalProposalsStepChecklistRetrieve).not.toHaveBeenCalled();

    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [contribution()],
    } as any);
    await user.click(screen.getByRole('button', { name: /Reload|Try again/ }));
    expect(await screen.findByTestId('report-panel')).toBeTruthy();
  });

  it('keeps the tab open while the reports are read again after a failure', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [],
    });
    vi.mocked(proposalProposalsContributionsList).mockRejectedValue(
      new Error('Bad gateway'),
    );
    route.current = { page: 'proposals', proposalUuid: P1 };
    renderApp();
    expect(await screen.findByText('Could not load your reports')).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: 'Documents' }));

    let answer: (value: unknown) => void = () => undefined;
    vi.mocked(proposalProposalsContributionsList).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }) as any,
    );
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    // Read again in the reports' column, the tabs as they were.
    expect(await screen.findByTestId('report-panel-loading')).toBeTruthy();
    expect(
      screen
        .getByRole('tab', { name: 'Documents' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    act(() => answer({ data: [contribution()] }));
    expect(await screen.findByTestId('report-panel')).toBeTruthy();
    expect(
      screen
        .getByRole('tab', { name: 'Documents' })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('asks once before leaving with answers not saved in two forms', async () => {
    const user = userEvent.setup();
    // Leave: a second form must not ask again.
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
    window.location.href = `http://localhost/proposals/${P1}/`;
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [
        contribution(),
        contribution({
          uuid: 'c-handed',
          contributor_uuid: 'expert-2',
          delegate_uuid: ME,
        }),
      ],
    });
    const panel = await openProposal();
    await waitFor(() =>
      expect(within(panel).getAllByRole('radiogroup')).toHaveLength(2),
    );
    for (const field of within(panel).getAllByRole('radiogroup')) {
      await user.click(within(field).getByRole('radio', { name: '4' }));
    }
    const pushState = vi.spyOn(window.history, 'pushState');
    await user.click(screen.getByRole('link', { name: 'Tasks' }));
    await waitFor(() => expect(pushState).toHaveBeenCalled());
    expect(useModal().confirm).toHaveBeenCalledTimes(1);
  });

  it('says to whom the user handed their report', async () => {
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [
        contribution({
          delegate_uuid: 'expert-2',
          delegate_full_name: 'Second Rapporteur',
          can_fill: false,
        }),
      ],
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByText('Handed to Second Rapporteur'),
    ).toBeTruthy();
    expect(within(panel).queryByText('Draft')).toBeNull();
  });

  it('closes the report of an archived call, as the portal does', async () => {
    vi.mocked(proposalProposalsRetrieve).mockResolvedValue({
      data: { ...proposal, call_state: 'archived' },
    } as any);
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    const panel = await openProposal();
    expect(
      await within(panel).findByText(
        'The call is archived: its evaluation is closed until the call is activated again.',
      ),
    ).toBeTruthy();
    // Read-only: nothing to type that could not be saved.
    expect(
      await within(panel).findByText('Convincing validation plan.'),
    ).toBeTruthy();
    for (const score of within(panel).getAllByRole('radio')) {
      expect((score as HTMLButtonElement).disabled).toBe(true);
    }
    for (const name of ['Save draft', 'Submit report', 'Decline']) {
      expect(within(panel).queryByRole('button', { name })).toBeNull();
    }
  });

  it('tells a call manager their report is withdrawn, and keeps its card', async () => {
    const user = userEvent.setup();
    vi.mocked(useModal().confirm).mockResolvedValue('No time' as any);
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    vi.mocked(proposalProposalsDeclineContribution).mockImplementation(() => {
      vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
        data: [contribution({ status: 'withdrawn' })],
      } as any);
      return Promise.resolve({
        data: contribution({ status: 'withdrawn' }),
      } as any);
    });
    const panel = await openProposal();
    await user.click(
      await within(panel).findByRole('button', { name: 'Decline' }),
    );
    await waitFor(() =>
      expect(useNotify().showSuccess).toHaveBeenCalledWith(
        "The report is withdrawn: it is no longer part of the step's work.",
      ),
    );
    expect(
      await within(panel).findByText(
        "You withdrew this report: it is no longer part of the step's work.",
      ),
    ).toBeTruthy();
    expect(within(panel).getByText('Withdrawn')).toBeTruthy();
  });

  it('clears a refused save once the answers change', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
    });
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockRejectedValue(
      new Error('Refused'),
    );
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    await user.click(within(panel).getByRole('button', { name: 'Save draft' }));
    expect(
      await within(panel).findByText('Unable to save checklist answers.'),
    ).toBeTruthy();
    await user.click(within(panel).getByRole('radio', { name: '3' }));
    expect(
      within(panel).queryByText('Unable to save checklist answers.'),
    ).toBeNull();
  });

  it('keeps the answers in view while a first submission turns into its slot', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [],
      form: reportForm({ assessment: 'Convincing validation plan.', score: 4 }),
    });
    vi.mocked(proposalProposalsSubmitContribution).mockImplementation(() => {
      vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
        data: [
          contribution({
            uuid: 'c-new',
            status: 'submitted',
            can_fill: false,
          }),
        ],
      } as any);
      // The slot's own form is still on its way.
      vi.mocked(proposalProposalsStepChecklistRetrieve).mockReturnValue(
        new Promise(() => undefined) as any,
      );
      return Promise.resolve({ data: {} } as any);
    });
    const panel = await openProposal();
    await user.click(
      await within(panel).findByRole('button', { name: 'Submit report' }),
    );
    await waitFor(() =>
      expect(within(panel).getByText('Submitted')).toBeTruthy(),
    );
    expect(within(panel).getByText('Convincing validation plan.')).toBeTruthy();
  });

  it('says why Save draft waits while the report is submitted', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProposalsSubmitContribution).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [contribution()],
      form: reportForm({ assessment: 'Convincing validation plan.', score: 4 }),
    });
    const panel = await openProposal();
    await user.click(
      await within(panel).findByRole('button', { name: 'Submit report' }),
    );
    await waitFor(() =>
      expect(proposalProposalsSubmitContribution).toHaveBeenCalled(),
    );
    const save = within(panel).getByRole('button', { name: 'Save draft' });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    expect(
      within(save).getByText('The answers are being submitted.'),
    ).toBeTruthy();
  });

  it('reads the contributions again once a file makes the slot of a report with none yet', async () => {
    const user = userEvent.setup();
    const form = reportForm();
    form.questions.push({
      uuid: 'q-file',
      description: 'Annex',
      question_type: 'file',
      required: false,
      allowed_file_types: ['.pdf'],
      section: null,
      dependencies_info: null,
      existing_answer: null,
    } as any);
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [],
      form,
    });
    vi.mocked(proposalProposalsUploadStepChecklistAnswerFile).mockResolvedValue(
      {
        data: {
          name: 'annex.pdf',
          size: 8,
          mime_type: 'application/pdf',
          stored_file_id: 'f1',
          limit: 1,
          discarded: [],
        },
      } as any,
    );
    const panel = await openProposal();
    await within(panel).findByLabelText('Upload files');
    const reads = vi.mocked(proposalProposalsContributionsList).mock.calls
      .length;
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [contribution({ uuid: 'c-new' })],
    } as any);
    await user.upload(
      within(panel).getByLabelText('Upload files'),
      new File(['%PDF-1.4'], 'annex.pdf', { type: 'application/pdf' }),
    );
    await waitFor(() =>
      expect(
        vi.mocked(proposalProposalsContributionsList).mock.calls.length,
      ).toBeGreaterThan(reads),
    );
    // The file is in the form still, not saved yet.
    expect(await within(panel).findByText('annex.pdf')).toBeTruthy();
  });

  /** The chair holds a report handed to them by another rapporteur. */
  const handedToChair = (extra = {}) =>
    contribution({
      uuid: 'c-handed',
      contributor_uuid: 'expert-2',
      delegate_uuid: ME,
      status: 'accepted',
      ...extra,
    });

  it('lets a report handed back go, with the answers not saved, and asks nothing more', async () => {
    const user = userEvent.setup();
    window.location.href = `http://localhost/proposals/${P1}/`;
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [handedToChair()],
      roles: [role({ role_uuid: 'role-chair' })],
    });
    vi.mocked(proposalProposalsDeclineContribution).mockImplementation(() => {
      // Back with its holder, who still lets the chair read it.
      vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
        data: [handedToChair({ delegate_uuid: null, status: 'pending' })],
      } as any);
      return Promise.resolve({
        data: handedToChair({ delegate_uuid: null, status: 'pending' }),
      } as any);
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    const draft = reportDraftKey(ME, P1, 'cs-ind', 'c-handed')!;
    await waitFor(() =>
      expect(window.sessionStorage.getItem(draft)).not.toBeNull(),
    );
    await user.click(within(panel).getByRole('button', { name: 'Hand back' }));
    await waitFor(() =>
      expect(within(panel).queryByRole('radiogroup')).toBeNull(),
    );
    // Its draft goes with it.
    expect(window.sessionStorage.getItem(draft)).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Tasks' }));
    expect(
      vi
        .mocked(useModal().confirm)
        .mock.calls.some(([title]) => title === 'Unsaved changes'),
    ).toBe(false);
  });

  it('guards a report handed back, once it is handed to the user again', async () => {
    const user = userEvent.setup();
    window.location.href = `http://localhost/proposals/${P1}/`;
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [handedToChair()],
      roles: [role({ role_uuid: 'role-chair' })],
    });
    vi.mocked(proposalProposalsDeclineContribution).mockImplementation(() => {
      vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
        data: [handedToChair({ delegate_uuid: null, status: 'pending' })],
      } as any);
      return Promise.resolve({
        data: handedToChair({ delegate_uuid: null, status: 'pending' }),
      } as any);
    });
    const panel = await openProposal();
    await user.click(await within(panel).findByRole('radio', { name: '4' }));
    await user.click(within(panel).getByRole('button', { name: 'Hand back' }));
    await waitFor(() =>
      expect(within(panel).queryByRole('radiogroup')).toBeNull(),
    );
    // Handed to the chair again, and taken over, with no reload.
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [handedToChair()],
    } as any);
    await act(() =>
      queryClient.invalidateQueries({ queryKey: ['ProposalContributions'] }),
    );
    await user.click(await within(panel).findByRole('radio', { name: '3' }));
    await user.click(screen.getByRole('link', { name: 'Tasks' }));
    expect(
      vi
        .mocked(useModal().confirm)
        .mock.calls.some(([title]) => title === 'Unsaved changes'),
    ).toBe(true);
  });

  it('opens no blank report once a report is handed back, for the tasks left behind', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual(), consolidated()],
      contributions: [handedToChair()],
      roles: [role({ role_uuid: 'role-chair' })],
    });
    // Its tasks, read before the hand back.
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page(
        ['contribute', 'accept_delegation'].map((needed) => ({
          key: 'contribution:c-handed',
          needed,
          needed_label: 'Write your report',
          detail: '',
          proposal_uuid: P1,
          proposal_name: 'Wind farm wake modelling',
          call_uuid: 'regular',
          call_name: 'Regular access 2027',
          call_step_uuid: 'cs-ind',
          step_name: 'Individual reports',
          offering_uuid: null,
          due_at: null,
          is_overdue: false,
          target: 'proposal',
          target_section: null,
          target_uuid: null,
          view: null,
        })),
      ),
    );
    vi.mocked(proposalProposalsDeclineContribution).mockImplementation(() => {
      // Back with its holder: the chair no longer reads it.
      vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
        data: [],
      } as any);
      return Promise.resolve({
        data: handedToChair({ delegate_uuid: null, status: 'pending' }),
      } as any);
    });
    const panel = await openProposal();
    await user.click(
      await within(panel).findByRole('button', { name: 'Hand back' }),
    );
    await waitFor(() =>
      expect(within(panel).queryByText('Individual reports')).toBeNull(),
    );
    await settled();
    expect(within(panel).queryByText('Not started')).toBeNull();
    expect(
      vi
        .mocked(proposalProposalsStepChecklistRetrieve)
        .mock.calls.some(([options]) => !options.query.contribution_uuid),
    ).toBe(false);
  });

  it('keeps the tab open as the report panel comes', async () => {
    const user = userEvent.setup();
    given({
      steps: [technical, individual({ contributor_proposal_role_uuid: null })],
      contributions: [],
    });
    route.current = { page: 'proposals', proposalUuid: P1 };
    renderApp();
    await user.click(await screen.findByRole('tab', { name: 'Documents' }));
    // A report is handed to the user meanwhile.
    vi.mocked(proposalProposalsContributionsList).mockResolvedValue({
      data: [handedToChair({ status: 'pending', can_accept: true })],
    } as any);
    await act(() =>
      queryClient.invalidateQueries({ queryKey: ['ProposalContributions'] }),
    );
    expect(await screen.findByTestId('report-panel')).toBeTruthy();
    expect(
      screen
        .getByRole('tab', { name: 'Documents' })
        .getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('links a report task to its panel in the app', async () => {
    given({ steps: [], contributions: [] });
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        {
          key: 't1',
          needed: 'contribute',
          needed_label: 'Write your report',
          detail: '',
          proposal_uuid: P1,
          proposal_name: 'Wind farm wake modelling',
          call_uuid: 'regular',
          call_name: 'Regular access 2027',
          call_step_uuid: 'cs-ind',
          step_name: 'Individual reports',
          due_at: null,
          is_overdue: false,
          target: 'proposal',
          target_section: 'step-contributions-cs-ind',
          target_uuid: null,
          view: null,
        },
      ]),
    );
    route.current = { page: 'tasks' };
    renderApp();
    const link = await screen.findByRole('link', {
      name: 'Write the report: Wind farm wake modelling',
    });
    expect(link.getAttribute('href')).toBe(`/proposals/${P1}/#report-cs-ind`);
    expect(
      screen.queryByRole('link', { name: /^Write in the portal/ }),
    ).toBeNull();
  });

  describe("another expert's report to approve", () => {
    const toApprove = (hasForm: boolean) =>
      given({
        steps: [
          technical,
          individual({ status: 'completed' }),
          consolidated({
            status: 'active',
            checklist_status: hasForm ? { has_checklist: true } : null,
          }),
        ],
        contributions: [
          contribution({
            uuid: 'c-lead',
            proposal_step_uuid: 's-con',
            call_step_uuid: 'cs-con',
            contributor_uuid: null,
            contributor_full_name: 'Expert 1',
            status: 'submitted',
            can_fill: false,
            can_approve: true,
            comment: 'We agree on funding it.',
            reopening: {
              is_being_revised: false,
              resubmitted_at: '2027-04-23T10:00:00Z',
            },
            approvals: [
              {
                uuid: 'a-mine',
                status: 'pending',
                is_current: true,
                is_own: true,
                question_comments: [],
              },
            ],
          }),
        ],
      });

    it('is approved without a form, and says it was revised', async () => {
      toApprove(false);
      const panel = await openProposal();
      const prompt = await within(panel).findByTestId('approve-contribution');
      expect(within(panel).getByText('We agree on funding it.')).toBeTruthy();
      expect(within(panel).getByTestId('revised-after-reopening')).toBeTruthy();
      expect(
        (within(prompt).getByRole('button', { name: 'Approve' }) as any)
          .disabled,
      ).toBe(false);
      expect(
        proposalProposalsStepChecklistResponsesList,
      ).not.toHaveBeenCalled();
    });

    it('waits for its answers, and loads them again', async () => {
      const user = userEvent.setup();
      vi.mocked(proposalProposalsStepChecklistResponsesList)
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValue({
          data: [
            {
              uuid: 'c-lead',
              answers: [
                {
                  question_uuid: 'q-assess',
                  question_description: 'Assessment of the proposal',
                  question_type: 'text_area',
                  answer_data: 'Strong plan.',
                  answer_display: 'Strong plan.',
                },
              ],
            },
          ],
        } as any);
      toApprove(true);
      const panel = await openProposal();
      const approve = async () =>
        (await within(panel).findByRole('button', { name: 'Approve' })) as any;
      expect((await approve()).disabled).toBe(true);
      await user.click(
        within(panel).getByRole('button', { name: 'Try again' }),
      );
      expect(await within(panel).findByText('Strong plan.')).toBeTruthy();
      expect((await approve()).disabled).toBe(false);
    });
  });
});
