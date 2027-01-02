import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { configureApiClient } from 'waldur-api-client';
import {
  callReviewerPoolsList,
  externalLinksList,
  myAssignmentBatchesList,
  proposalExpertContractsList,
  proposalMyTasksList,
  proposalProposalsChecklistRetrieve,
  proposalProposalsReleasedReportsList,
  proposalProposalsResourcesList,
  proposalProposalsRetrieve,
  proposalProposalsStepInputsList,
  proposalProposalsWorkflowStatesList,
  proposalRoleAssignmentsList,
  rolesList,
  usersMeRetrieve,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { App } from './App';

// The test environment's location is a mock the History API does not move:
// the page is chosen here instead.
const route = vi.hoisted(() => ({
  current: { page: 'tasks' } as { page: string; proposalUuid?: string },
}));
vi.mock('./router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./router')>()),
  useRoute: () => route.current,
}));

// The proposal the page opens: the page asks the API only about a UUID.
const P1 = '0a1b2c3d4e5f40718293a4b5c6d7e8f9';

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

// The identity of the applicant team, which a call that hides it must keep
// off the page: the API leaves it out, and nothing else may bring it in.
const TEAM = {
  name: 'Mari Maasikas',
  email: 'mari.maasikas@example.org',
  institution: 'University of Tartu',
};

const proposal = (extra = {}) => ({
  uuid: P1,
  slug: 'reg-2027-014',
  name: 'Wind farm wake modelling',
  description: 'Large-eddy simulations of wakes behind offshore turbines.',
  project_summary: 'Wakes cost offshore farms a tenth of their yield.',
  call_uuid: 'regular',
  call_name: 'Regular access 2027',
  round: { uuid: 'r1', name: 'Cut-off 2027-03', cutoff_time: '2027-03-01' },
  state: 'in_review',
  submitted_at: '2027-02-20T10:00:00Z',
  requested_duration_months: 12,
  science_fields: [],
  panel_name: 'Engineering',
  supporting_documentation: [
    {
      uuid: 'd1',
      file: 'http://api.example.org/api/media/doc-1/',
      file_name: 'proposals/workplan_Ab12cdE.pdf',
      file_size: 2048,
      file_hash: null,
      created: '2027-02-20T10:00:00Z',
    },
  ],
  // As the API returns them when the call hides the applicant's identity.
  created_by_name: '',
  applicant_full_name: '',
  applicant_first_name: '',
  applicant_last_name: '',
  applicant_email: '',
  applicant_organization: '',
  applicant_affiliations: [],
  ...extra,
});

const checklist = {
  checklist: { name: 'Application form' },
  questions: [
    {
      uuid: 'q1',
      description: 'Scientific case',
      question_type: 'text_area',
      existing_answer: {
        answer_data: 'Wake losses are underestimated by current models.',
        // The answer's author, a member of the team: never shown.
        user_name: TEAM.name,
      },
      section: null,
      dependencies_info: null,
    },
    {
      uuid: 'q2',
      description: 'Detailed work plan',
      question_type: 'file',
      existing_answer: {
        answer_data: {
          name: 'detailed-plan.pdf',
          size: 4096,
          stored_file_id: '1f1e5c1a-0b7d-4c3e-9a51-6d2f8e4b7c01',
        },
        user_name: TEAM.name,
      },
      section: null,
      dependencies_info: null,
    },
  ],
};

const step = {
  uuid: 'step-1',
  call_step_uuid: 'cs-report',
  step_name: 'Individual report',
  kind: 'contribution',
  outcome_set: 'evaluation',
  status: 'active',
  input_step_uuids: ['cs-tech'],
};

const stepInputs = [
  {
    step: {
      uuid: 'step-0',
      call_step_uuid: 'cs-tech',
      step_name: 'Technical assessment',
      status: 'completed',
      outcome: null,
    },
    reviews: [],
    contributions: [
      {
        uuid: 'c1',
        is_per_offering: true,
        offering_name: 'CPU partition',
        contributor_full_name: 'Site engineer',
        submitted_at: '2027-04-01T00:00:00Z',
        comment: 'The code scales to 2,048 nodes.',
        answers: [],
      },
    ],
  },
];

const task = (extra = {}) => ({
  key: 't1',
  needed: 'contribute',
  needed_label: 'Write your report',
  detail: '',
  proposal_uuid: P1,
  proposal_name: 'Wind farm wake modelling',
  call_uuid: 'regular',
  call_name: 'Regular access 2027',
  round_uuid: 'r1',
  round_name: 'Cut-off 2027-03',
  step_name: 'Individual report',
  due_at: '2027-05-10T00:00:00Z',
  is_overdue: false,
  target: 'proposal',
  target_section: 'step-contributions-cs-report',
  target_uuid: null,
  view: null,
  ...extra,
});

/** The page the app opens on. */
const openPage = (page: string, proposalUuid?: string) => {
  route.current = { page, proposalUuid };
};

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

/** The roles the API lists: all of them, or those on the proposal asked. */
const withRoles = (roles: ReturnType<typeof role>[]) =>
  vi
    .mocked(proposalRoleAssignmentsList)
    .mockImplementation(((options) =>
      Promise.resolve(
        page(
          roles.filter(
            (item) =>
              !options?.query?.proposal_uuid ||
              item.proposal_uuid === options.query.proposal_uuid,
          ),
        ),
      )) as any);

describe('Expert workspace: a proposal', () => {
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
    vi.mocked(callReviewerPoolsList).mockResolvedValue(page([]));
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({ data: [] } as any);
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([task()]));
    withRoles([role()]);
    vi.mocked(proposalProposalsRetrieve).mockResolvedValue({
      data: proposal(),
    } as any);
    vi.mocked(proposalProposalsResourcesList).mockResolvedValue(
      page([
        {
          uuid: 'rr1',
          limits: { node_hours: 400000 },
          requested_offering: {
            uuid: 'ro1',
            offering_name: 'CPU partition',
            components: [
              {
                type: 'node_hours',
                name: 'Node hours',
                measured_unit: 'node hours',
              },
            ],
          },
        },
      ]),
    );
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: checklist,
    } as any);
    vi.mocked(proposalProposalsWorkflowStatesList).mockResolvedValue({
      data: [step],
    } as any);
    vi.mocked(proposalProposalsStepInputsList).mockResolvedValue({
      data: stepInputs,
    } as any);
    vi.mocked(proposalProposalsReleasedReportsList).mockResolvedValue({
      data: [],
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    openPage('tasks');
  });

  it('reads every tab of a proposal the role opens', async () => {
    const user = userEvent.setup();
    openPage('proposals', P1);
    renderApp();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Wind farm wake modelling',
      }),
    ).toBeTruthy();
    expect(
      vi
        .mocked(proposalRoleAssignmentsList)
        .mock.calls.some(
          ([options]) =>
            options.query.proposal_uuid === P1 &&
            options.query.user_uuid === 'expert-1',
        ),
    ).toBe(true);
    // The header: the user's part, when it is due, what is asked.
    expect(
      await screen.findByText(
        /Your role: Rapporteur \(lead\) · Individual report due .* · CPU partition: 400,000 node hours requested/,
      ),
    ).toBeTruthy();
    // Summary.
    expect(screen.getByText('Regular access 2027')).toBeTruthy();
    expect(
      screen.getByText('Wakes cost offshore farms a tenth of their yield.'),
    ).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Application form' }));
    expect(await screen.findByText('Scientific case')).toBeTruthy();
    expect(
      screen.getByText('Wake losses are underestimated by current models.'),
    ).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Documents' }));
    const documents = await screen.findAllByTestId('proposal-document');
    expect(documents.map((row) => row.textContent)).toEqual([
      expect.stringContaining('detailed-plan.pdf'),
      expect.stringContaining('workplan.pdf'),
    ]);
    expect(
      within(documents[1]).getByRole('button', {
        name: 'Download workplan.pdf',
      }),
    ).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: 'Technical assessment' }));
    expect(
      await screen.findByText('The code scales to 2,048 nodes.'),
    ).toBeTruthy();
    expect(
      vi.mocked(proposalProposalsStepInputsList).mock.calls[0][0].query,
    ).toMatchObject({ step_uuid: 'cs-report' });
  });

  it('never shows the team, even where the API discloses it', async () => {
    // A call that discloses the team: the API names them on the proposal
    // and as the answers' authors. The page reads the proposal, not who
    // wrote it, so none of it may show on any tab.
    vi.mocked(proposalProposalsRetrieve).mockResolvedValue({
      data: proposal({
        created_by_name: TEAM.name,
        applicant_full_name: TEAM.name,
        applicant_email: TEAM.email,
        applicant_organization: TEAM.institution,
        applicant_affiliations: [{ organization: TEAM.institution }],
      }),
    } as any);
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        ...checklist,
        questions: checklist.questions.map((question) => ({
          ...question,
          existing_answer: {
            ...question.existing_answer,
            user_email: TEAM.email,
            user_organization: TEAM.institution,
          },
        })),
      },
    } as any);
    const user = userEvent.setup();
    openPage('proposals', P1);
    renderApp();
    await screen.findByText(/CPU partition: 400,000 node hours requested/);
    const seen: string[] = [document.body.textContent ?? ''];
    for (const tab of [
      'Application form',
      'Documents',
      'Technical assessment',
    ]) {
      await user.click(screen.getByRole('tab', { name: tab }));
      await screen.findByRole('tabpanel');
      // Each tab's content, once it has loaded.
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
      seen.push(document.body.textContent ?? '');
    }
    // The tabs did render the answers the identity came with.
    expect(seen.join(' ')).toContain('Wake losses are underestimated');
    expect(seen.join(' ')).toContain('detailed-plan.pdf');
    for (const text of seen) {
      expect(text).not.toContain(TEAM.name);
      expect(text).not.toContain(TEAM.email);
      expect(text).not.toContain(TEAM.institution);
    }
  });

  it("shows what the API serves whatever the expert's contracts say", async () => {
    // A call may record contracts without requiring them, and keeps the
    // roles it granted before it required one; only the API knows.
    vi.mocked(proposalExpertContractsList).mockResolvedValue(
      page([{ uuid: 'k1', call: 'regular', round: null, is_signed: false }]),
    );
    openPage('proposals', P1);
    renderApp();
    expect(await screen.findByRole('tab', { name: 'Summary' })).toBeTruthy();
    expect(screen.queryByText('Waiting for your contract')).toBeNull();
  });

  it('reads an address that names no proposal as not open', async () => {
    openPage('proposals', 'not-a-proposal');
    renderApp();
    expect(
      await screen.findByText('This proposal is not open to you'),
    ).toBeTruthy();
    expect(screen.queryByText('Could not load the proposal')).toBeNull();
    expect(
      vi
        .mocked(proposalRoleAssignmentsList)
        .mock.calls.some(([options]) => options?.query?.proposal_uuid),
    ).toBe(false);
    expect(proposalProposalsRetrieve).not.toHaveBeenCalled();
  });

  it('lists the supporting documents of a call with no application form', async () => {
    // As the API client rejects it: the body next to the response's details.
    const body = { detail: 'No checklist configured for this object' };
    vi.mocked(proposalProposalsChecklistRetrieve).mockRejectedValue({
      ...body,
      data: body,
      response: { status: 400 },
      status: 400,
    });
    const user = userEvent.setup();
    openPage('proposals', P1);
    renderApp();
    await user.click(
      await screen.findByRole('tab', { name: 'Application form' }),
    );
    expect(
      await screen.findByText('No application form answers to show.'),
    ).toBeTruthy();
    expect(
      screen.queryByText('Could not load the application form'),
    ).toBeNull();

    await user.click(screen.getByRole('tab', { name: 'Documents' }));
    const documents = await screen.findAllByTestId('proposal-document');
    expect(documents.map((row) => row.textContent)).toEqual([
      expect.stringContaining('workplan.pdf'),
    ]);
    expect(
      screen.queryByText('Could not load the files of the application form'),
    ).toBeNull();
  });

  it('keeps the supporting documents when the form fails to load', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockRejectedValue({
      response: { status: 500 },
      status: 500,
    });
    const user = userEvent.setup();
    openPage('proposals', P1);
    renderApp();
    await user.click(await screen.findByRole('tab', { name: 'Documents' }));
    expect(
      await screen.findByText(
        'Could not load the files of the application form',
      ),
    ).toBeTruthy();
    expect(
      screen.getAllByTestId('proposal-document').map((row) => row.textContent),
    ).toEqual([expect.stringContaining('workplan.pdf')]);
  });

  it('reads a repeating group cell by cell and leaves hidden files out', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        ...checklist,
        questions: [
          ...checklist.questions,
          {
            uuid: 'q3',
            description: 'Ethics approval',
            question_type: 'file',
            // Asked only for another answer to the scientific case: the
            // file kept from before is no part of the application.
            dependencies_info: {
              logic: 'and',
              conditions: [
                {
                  question_uuid: 'q1',
                  operator: 'equals',
                  value: 'Human subjects',
                },
              ],
            },
            existing_answer: {
              answer_data: {
                name: 'old-ethics.pdf',
                stored_file_id: '2f1e5c1a-0b7d-4c3e-9a51-6d2f8e4b7c02',
              },
            },
            section: null,
          },
          {
            uuid: 'q4',
            description: 'Team',
            question_type: 'repeating_group',
            children: [
              {
                uuid: 'c-role',
                description: 'Position',
                question_type: 'single_select',
                question_options: [
                  { uuid: 'o-pi', label: 'Principal investigator' },
                ],
              },
              { uuid: 'c-cv', description: 'CV', question_type: 'file' },
              {
                uuid: 'c-letter',
                description: 'Support letter',
                question_type: 'file',
                // Asked only of a co-investigator's row: this row's file is
                // kept from before, and is no part of the application.
                dependencies_info: {
                  logic: 'and',
                  conditions: [
                    {
                      question_uuid: 'c-role',
                      operator: 'equals',
                      value: 'o-co',
                    },
                  ],
                },
              },
            ],
            existing_answer: {
              answer_data: [
                {
                  'c-role': 'o-pi',
                  'c-cv': {
                    name: 'cv-pi.pdf',
                    size: 1024,
                    stored_file_id: '3f1e5c1a-0b7d-4c3e-9a51-6d2f8e4b7c03',
                  },
                  'c-letter': {
                    name: 'support-letter.pdf',
                    stored_file_id: '4f1e5c1a-0b7d-4c3e-9a51-6d2f8e4b7c04',
                  },
                },
              ],
            },
            section: null,
            dependencies_info: null,
          },
        ],
      },
    } as any);
    const user = userEvent.setup();
    openPage('proposals', P1);
    renderApp();
    await user.click(
      await screen.findByRole('tab', { name: 'Application form' }),
    );
    expect(await screen.findByText('Principal investigator')).toBeTruthy();
    expect(screen.queryByText('o-pi')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Download cv-pi.pdf (1 KB)' }),
    ).toBeTruthy();
    expect(screen.queryByText('Ethics approval')).toBeNull();
    expect(document.body.textContent).not.toContain('support-letter.pdf');

    await user.click(screen.getByRole('tab', { name: 'Documents' }));
    const documents = await screen.findAllByTestId('proposal-document');
    expect(documents.map((row) => row.textContent)).toEqual([
      expect.stringContaining('detailed-plan.pdf'),
      expect.stringContaining('Team › Row 1 › CV'),
      expect.stringContaining('workplan.pdf'),
    ]);
    expect(document.body.textContent).not.toContain('old-ethics.pdf');
    expect(document.body.textContent).not.toContain('support-letter.pdf');
  });

  it("shows an applicant's images from other sites as links", async () => {
    // The API on an origin of its own, as a micro-app may be served.
    configureApiClient({ apiEndpoint: 'https://api.example.org/' });
    onTestFinished(() => configureApiClient(undefined as never));
    const user = userEvent.setup();
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        ...checklist,
        questions: [
          {
            uuid: 'q-rich',
            description: 'Illustrated case',
            question_type: 'rich_text',
            existing_answer: {
              answer_data:
                'See ![wake](https://tracker.example.com/p.gif), ' +
                '![mesh](https://api.example.org/api/media/mesh/) and ' +
                '![plot](/api/media/plot/).',
            },
            section: null,
            dependencies_info: null,
          },
          {
            uuid: 'q-team',
            description: 'Team',
            question_type: 'repeating_group',
            children: [
              {
                uuid: 'c-bio',
                description: 'Biography',
                question_type: 'rich_text',
              },
            ],
            existing_answer: {
              answer_data: [
                {
                  'c-bio':
                    'Photo: ![portrait](https://tracker.example.com/q.gif)',
                },
              ],
            },
            section: null,
            dependencies_info: null,
          },
        ],
      },
    } as any);
    openPage('proposals', P1);
    renderApp();
    await user.click(
      await screen.findByRole('tab', { name: 'Application form' }),
    );
    await screen.findByText('Illustrated case');
    // The API's uploads show, wherever the API is.
    expect(screen.getByRole('img', { name: 'mesh' }).getAttribute('src')).toBe(
      'https://api.example.org/api/media/mesh/',
    );
    expect(screen.getByRole('img', { name: 'plot' }).getAttribute('src')).toBe(
      '/api/media/plot/',
    );
    // Another site's images are links, in a repeating group's cells too.
    for (const [name, href] of [
      ['wake', 'https://tracker.example.com/p.gif'],
      ['portrait', 'https://tracker.example.com/q.gif'],
    ]) {
      expect(screen.queryByRole('img', { name })).toBeNull();
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(
        href,
      );
    }
  });

  it('adds "(lead)" only to a role whose key does not say so already', async () => {
    withRoles([
      role({ role_key: 'lead_rapporteur', role_name: 'Juhtiv raportöör' }),
    ]);
    openPage('proposals', P1);
    renderApp();
    expect(await screen.findByRole('tab', { name: 'Summary' })).toBeTruthy();
    expect(document.body.textContent).toContain('Juhtiv raportöör');
    expect(document.body.textContent).not.toContain('Juhtiv raportöör (lead)');
  });

  it('leaves out the steps coming up, which the Tasks page alone lists', async () => {
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([
        task(),
        task({
          key: 'upcoming:t2',
          is_upcoming: true,
          waits_for: ['Individual report'],
          step_name: 'Consolidated report',
          // A deadline the backend does not give a step coming up: here to
          // show the task would be read if it were not left out.
          due_at: '2027-06-01T00:00:00Z',
        }),
      ]),
    );
    openPage('proposals', P1);
    renderApp();
    // The summary lists every deadline of the user's open reports.
    expect(
      await screen.findByText(
        'Wakes cost offshore farms a tenth of their yield.',
      ),
    ).toBeTruthy();
    expect(screen.getAllByText(/Individual report due /).length).toBeTruthy();
    expect(document.body.textContent).not.toContain('Consolidated report');
  });

  it('says so when no step releases anything to the user', async () => {
    vi.mocked(proposalProposalsStepInputsList).mockRejectedValue({
      response: { status: 403 },
      status: 403,
    });
    const user = userEvent.setup();
    openPage('proposals', P1);
    renderApp();
    await user.click(
      await screen.findByRole('tab', { name: 'Technical assessment' }),
    );
    expect(
      await screen.findByText(
        'Nothing from the earlier steps is released to you yet.',
      ),
    ).toBeTruthy();
  });

  it('shows nothing of the proposal before the conflict is confirmed', async () => {
    withRoles([role({ awaits_coi_confirmation: true })]);
    openPage('proposals', P1);
    renderApp();
    expect(
      await screen.findByText('Confirm you have no conflict of interest first'),
    ).toBeTruthy();
    expect(proposalProposalsRetrieve).not.toHaveBeenCalled();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Back to your tasks' }),
    ).toBeTruthy();
  });

  it('shows nothing of the proposal while the role waits for its contract', async () => {
    withRoles([
      role({ awaits_expert_contract: true, awaits_coi_confirmation: true }),
    ]);
    openPage('proposals', P1);
    renderApp();
    expect(await screen.findByText('Waiting for your contract')).toBeTruthy();
    // The contract comes first: the confirmation waits for it, and is what
    // opens the proposal once the contract is signed.
    expect(
      screen.queryByText('Confirm you have no conflict of interest first'),
    ).toBeNull();
    expect(
      screen.getByText(
        /Once your expert contract is signed, confirm you have no conflict of interest to open the proposal\./,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/The proposal opens to you once/)).toBeNull();
    expect(proposalProposalsRetrieve).not.toHaveBeenCalled();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Back to your tasks' }),
    ).toBeTruthy();
  });

  it('says the signature alone opens the proposal when no confirmation is asked', async () => {
    withRoles([
      role({ awaits_expert_contract: true, awaits_coi_confirmation: false }),
    ]);
    openPage('proposals', P1);
    renderApp();
    expect(await screen.findByText('Waiting for your contract')).toBeTruthy();
    expect(
      screen.getByText(
        /The proposal opens to you once your expert contract is signed\./,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/confirm you have no conflict/)).toBeNull();
    expect(proposalProposalsRetrieve).not.toHaveBeenCalled();
  });

  it('opens nothing on a role with a conflict standing', async () => {
    withRoles([role({ has_standing_conflict: true })]);
    openPage('proposals', P1);
    renderApp();
    expect(
      await screen.findByText('This proposal is not open to you'),
    ).toBeTruthy();
    expect(proposalProposalsRetrieve).not.toHaveBeenCalled();
  });

  it.each([403, 404])(
    'reads a %s on the proposal as not open, not as an error',
    async (status) => {
      withRoles([]);
      vi.mocked(proposalProposalsRetrieve).mockRejectedValue({
        response: { status },
      });
      openPage('proposals', P1);
      renderApp();
      expect(
        await screen.findByText('This proposal is not open to you'),
      ).toBeTruthy();
      expect(screen.queryByText('Could not load the proposal')).toBeNull();
      expect(screen.queryByRole('tab')).toBeNull();
    },
  );
});

describe('Expert workspace: my proposals', () => {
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
    vi.mocked(callReviewerPoolsList).mockResolvedValue(page([]));
    vi.mocked(myAssignmentBatchesList).mockResolvedValue({ data: [] } as any);
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([]));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    openPage('tasks');
  });

  it('lists only the proposals the roles open now, linked to the app', async () => {
    withRoles([
      role(),
      role({
        uuid: 'role-2',
        proposal_uuid: 'p2',
        proposal_name: 'Still to confirm',
        awaits_coi_confirmation: true,
      }),
      role({
        uuid: 'role-3',
        proposal_uuid: 'p3',
        proposal_name: 'Conflict reported',
        has_standing_conflict: true,
      }),
      role({
        uuid: 'role-4',
        proposal_uuid: 'p4',
        proposal_name: 'Ocean mixing',
        call_uuid: 'fast',
        call_name: 'Fast track',
        role_name: 'Second rapporteur',
        is_lead: false,
      }),
    ]);
    openPage('proposals');
    renderApp();
    const link = await screen.findByRole('link', {
      name: 'Wind farm wake modelling',
    });
    expect(link.getAttribute('href')).toBe(`/proposals/${P1}/`);
    expect(
      screen
        .getAllByTestId('proposals-group')
        .map((group) => group.textContent),
    ).toEqual(['Regular access 2027', 'Fast track']);
    expect(screen.getByRole('link', { name: 'Ocean mixing' })).toBeTruthy();
    expect(screen.queryByText('Still to confirm')).toBeNull();
    expect(screen.queryByText('Conflict reported')).toBeNull();
  });

  it('lists a proposal once, with every role the user holds on it', async () => {
    withRoles([
      role(),
      role({ uuid: 'role-5', role_name: 'Panel member', is_lead: false }),
    ]);
    openPage('proposals');
    renderApp();
    expect(
      await screen.findAllByRole('link', { name: 'Wind farm wake modelling' }),
    ).toHaveLength(1);
    expect(screen.getByText('Panel member')).toBeTruthy();
  });

  it('links a review task to the proposal in the app and its form in the portal', async () => {
    withRoles([]);
    vi.mocked(proposalMyTasksList).mockResolvedValue(
      page([task({ needed: 'review', target: 'review', target_uuid: 'rv1' })]),
    );
    renderApp();
    const read = await screen.findByRole('link', {
      name: 'Read the proposal: Wind farm wake modelling',
    });
    expect(read.getAttribute('href')).toBe(`/proposals/${P1}/`);
    expect(
      screen
        .getByRole('link', {
          name: 'Write in the portal: Wind farm wake modelling',
        })
        .getAttribute('href'),
    ).toMatch(/\/proposal-review\/rv1\/$/);
  });
});
