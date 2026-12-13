import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ProposalDetails } from './ProposalDetails';

// The sections around the application form's load data of their own and are
// covered by their own tests; here they only take up their place on the page.
vi.mock('./AllocationOutcomeSection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./AllocationOutcomeSection')>()),
  AllocationOutcomeSection: () => null,
  AllocationStartBanner: () => null,
}));
vi.mock('./AwardedResourcesSection', () => ({
  AwardedResourcesSection: () => null,
}));
vi.mock('./AwardResponseActions', () => ({ AwardResponseActions: () => null }));
vi.mock('./create/ProjectDetailsSummary', () => ({
  ProjectDetailsSummary: () => null,
}));
vi.mock('./create/ProposalDetailsOverviewStep', () => ({
  ProposalDetailsOverviewStep: () => null,
}));
vi.mock('./create/ResourceRequestsSummary', () => ({
  ResourceRequestsSummary: () => null,
}));
vi.mock('./create/utils', () => ({
  CreateManualAssignmentDialog: () => null,
  useCanCreateReview: () => false,
}));
vi.mock('./StepChecklistSection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./StepChecklistSection')>()),
  StepChecklistSection: () => null,
}));
vi.mock('./contributions/StepContributionsSection', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('./contributions/StepContributionsSection')
  >()),
  StepContributionsSection: () => null,
}));
vi.mock('./WorkflowStepActions', () => ({ WorkflowStepActions: () => null }));
// The team list renders its own card, which the open state reaches through
// `section`: kept, with nothing in it.
vi.mock('../team/ProposalUsersListSummary', async () => {
  const { AccordionCard } = await import('waldur-ui');
  return {
    ProposalUsersListSummary: ({ section }) =>
      section ? (
        <AccordionCard
          id={section.id}
          title={section.title}
          subtitle={section.subtitle}
          {...section.openProps}
        >
          {null}
        </AccordionCard>
      ) : null,
  };
});
vi.mock('@/proposals/ProposalCostTotal', () => ({
  ProposalCostTotal: () => null,
}));
vi.mock('@/proposals/useProposalResourceRows', () => ({
  useProposalResourceRows: () => ({ data: [] }),
}));
vi.mock('@/proposals/callQueries', () => ({
  useCallFixedDuration: () => null,
}));
vi.mock('../workflow/queries', () => ({
  fetchProposalWorkflowStates: () => Promise.resolve([]),
  proposalWorkflowStatesKey: (uuid: string) => ['ProposalWorkflowStates', uuid],
}));
vi.mock('@/proposals/awardedResources', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/proposals/awardedResources')>()),
  useAwardedResources: () => ({ data: undefined }),
}));
// The progress rail, reduced to the entries it is handed.
vi.mock('@/wizard/FormSteps', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/wizard/FormSteps')>()),
  FormSteps: ({ steps, onSelect }) => (
    <ul aria-label="On this page">
      {steps.map((step) => (
        <li key={step.id}>
          <a
            href={`#${step.id}`}
            onClick={(event) => {
              event.preventDefault();
              onSelect?.(step.id);
            }}
          >
            {step.label}
          </a>
        </li>
      ))}
    </ul>
  ),
}));

const proposal = {
  uuid: 'proposal-1',
  call_uuid: 'call-1',
  compliance_status: { has_checklist: true },
} as any;

const renderDetails = () =>
  renderWithProviders(
    <ProposalDetails proposal={proposal} refetch={vi.fn()} />,
  );

const progress = () => screen.getByRole('list', { name: 'On this page' });

const teamToggle = () => screen.getByRole('button', { name: /^Project team/ });

const complianceCard = () =>
  screen.queryByRole('button', { name: /^Application form/ });

describe('ProposalDetails application form section', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists the section while the answers load, with the team folded', () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockReturnValue(
      new Promise(() => {}) as any,
    );

    renderDetails();

    expect(
      within(progress()).getByText('Application form'),
    ).toBeInTheDocument();
    expect(teamToggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('lists the section for a viewer who may read the answers', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: { questions: [] },
    } as any);

    renderDetails();

    await waitFor(() =>
      expect(proposalProposalsChecklistRetrieve).toHaveBeenCalled(),
    );
    expect(
      within(progress()).getByText('Application form'),
    ).toBeInTheDocument();
    expect(complianceCard()).toBeInTheDocument();
    expect(teamToggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens the form from its entry under On this page', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: { questions: [] },
    } as any);

    renderDetails();
    await waitFor(() => expect(complianceCard()).toBeInTheDocument());
    expect(complianceCard()).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(
      within(progress()).getByRole('link', { name: 'Application form' }),
    );

    expect(complianceCard()).toHaveAttribute('aria-expanded', 'true');
  });

  it('drops the section for a viewer who is refused, the team staying folded', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockRejectedValue({
      response: { status: 403, data: { detail: 'Not allowed.' } },
    });

    renderDetails();

    await waitFor(() =>
      expect(
        within(progress()).queryByText('Application form'),
      ).not.toBeInTheDocument(),
    );
    expect(complianceCard()).not.toBeInTheDocument();
    // The team is reference: folded, whether or not the form is shown.
    expect(teamToggle()).toHaveAttribute('aria-expanded', 'false');
  });

  // A request that is still pending, refused once the test says so.
  const pendingRefusal = () => {
    let refuse: () => void;
    const request = new Promise((_, reject) => {
      refuse = () =>
        reject({ response: { status: 403, data: { detail: 'Not allowed.' } } });
    });
    vi.mocked(proposalProposalsChecklistRetrieve).mockReturnValue(
      request as any,
    );
    return () => refuse();
  };

  it('keeps the team open when the viewer opened it before being refused', async () => {
    const refuse = pendingRefusal();

    renderDetails();
    await userEvent.click(teamToggle());
    expect(teamToggle()).toHaveAttribute('aria-expanded', 'true');

    refuse();
    await waitFor(() => expect(complianceCard()).not.toBeInTheDocument());
    expect(teamToggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the team folded when the viewer folded it before being refused', async () => {
    const refuse = pendingRefusal();

    renderDetails();
    await userEvent.click(teamToggle());
    await userEvent.click(teamToggle());
    expect(teamToggle()).toHaveAttribute('aria-expanded', 'false');

    refuse();
    await waitFor(() => expect(complianceCard()).not.toBeInTheDocument());
    expect(teamToggle()).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('ProposalDetails read as the applicant view', () => {
  it('says what the applicant was asked to change', () => {
    renderWithProviders(
      <ProposalDetails
        proposal={{
          ...proposal,
          state: 'in_review',
          open_change_requests: [
            {
              uuid: 'request-1',
              step_name: 'Administrative check',
              message: 'Please rename it.',
              unlocked_parts: ['field:name', 'compliance'],
              due_at: null,
              is_open: true,
            },
          ],
        }}
        refetch={vi.fn()}
      />,
    );
    const notice = screen.getByTestId('change-request-notice');
    expect(notice).toHaveTextContent('Please rename it.');
    // The name of the form's one card, with sections or without.
    expect(notice).toHaveTextContent('You may edit: Name, Application form.');
  });
});

describe('ProposalDetails application form with sections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const answered = (
    uuid: string,
    section: string | null = null,
    extra: Record<string, unknown> = {},
  ) => ({
    uuid,
    description: `Question ${uuid}`,
    question_type: 'text_input',
    section,
    existing_answer: { answer_data: `Answer ${uuid}` },
    ...extra,
  });
  // Shown only while `uuid` is answered "yes", which no answer here is.
  const hiddenUnless = (uuid: string) => ({
    dependencies_info: {
      logic: 'and',
      conditions: [
        {
          question_uuid: uuid,
          question_description: uuid,
          operator: 'equals',
          required_value: 'yes',
        },
      ],
    },
  });
  const layout = (
    uuid: string,
    question_type: 'section' | 'title' | 'instructions',
    description: string,
    extra: Record<string, unknown> = {},
  ) => ({
    uuid,
    description,
    question_type,
    section: null,
    existing_answer: null,
    ...extra,
  });

  const answering = (questions: any[]) =>
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        checklist: { uuid: 'form', name: 'Eligibility form' },
        questions,
      },
    } as any);

  // The form's card, opened once its answers are in.
  const openForm = async () => {
    await waitFor(() =>
      expect(proposalProposalsChecklistRetrieve).toHaveBeenCalled(),
    );
    await userEvent.click(complianceCard());
  };

  // The boxes in the form's card, by their headings.
  const boxes = () =>
    within(screen.getByTestId('application-form-boxes'))
      .getAllByRole('region')
      .map((box) => box.getAttribute('aria-label'));

  it('shows each section as a box of the one card, in form order', async () => {
    answering([
      layout('a', 'section', 'Institution', {
        user_guidance: 'Where you work.',
      }),
      answered('a1', 'a'),
      layout('b', 'section', 'Funding'),
      answered('b1', 'b'),
      layout('c', 'section', 'Ethics'),
      answered('c1', 'c'),
    ]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer c1')).toBeInTheDocument();
    expect(boxes()).toEqual(['Institution', 'Funding', 'Ethics']);
    expect(screen.getByText('Where you work.')).toBeInTheDocument();
    // One entry under On this page, whatever the sections.
    expect(
      within(progress()).getByText('Application form'),
    ).toBeInTheDocument();
    expect(
      within(progress()).queryByText('Institution'),
    ).not.toBeInTheDocument();
  });

  it("shows a section's answers under its box heading only", async () => {
    answering([
      layout('a', 'section', 'Institution'),
      answered('a1', 'a'),
      layout('a-t', 'title', 'Contacts', { section: 'a' }),
      answered('a2', 'a'),
    ]);

    renderDetails();
    await openForm();

    const box = await screen.findByRole('region', { name: 'Institution' });
    expect(within(box).getByText('Answer a1')).toBeInTheDocument();
    // A title inside the section stays a heading below the box's own.
    expect(within(box).getByText('Contacts').tagName).toBe('H6');
    expect(screen.getAllByText('Institution')).toHaveLength(1);
  });

  it("titles questions outside a section as the applicant's form does", async () => {
    answering([
      layout('t', 'title', 'Before you start'),
      answered('q0'),
      layout('a', 'section', 'Institution'),
      answered('a1', 'a'),
      answered('q9'),
    ]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer q9')).toBeInTheDocument();
    expect(boxes()).toEqual([
      'Before you start',
      'Institution',
      'Eligibility form',
    ]);
  });

  it('splits around a section the answers hide, as the applicant saw it', async () => {
    answering([
      layout('t1', 'title', 'Personal'),
      answered('q1'),
      layout('f', 'section', 'Funding', hiddenUnless('q1')),
      answered('f1', 'f'),
      layout('t2', 'title', 'Ethics'),
      answered('q2'),
    ]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer q2')).toBeInTheDocument();
    expect(boxes()).toEqual(['Personal', 'Ethics']);
    expect(screen.queryByText('Answer f1')).not.toBeInTheDocument();
  });

  it('leaves out the answer to a question the answers hide', async () => {
    answering([answered('q1'), answered('q2', null, hiddenUnless('q1'))]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer q1')).toBeInTheDocument();
    expect(screen.queryByText('Answer q2')).not.toBeInTheDocument();
  });

  it('names a box by the form without continuing a part left out', async () => {
    answering([
      layout('i', 'instructions', 'Welcome'),
      layout('a', 'section', 'Institution'),
      answered('a1', 'a'),
      answered('q9'),
    ]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer q9')).toBeInTheDocument();
    expect(boxes()).toEqual(['Institution', 'Eligibility form']);
  });

  it('marks a repeated title as continued', async () => {
    answering([
      layout('t1', 'title', 'Before you start'),
      answered('q0'),
      layout('a', 'section', 'Institution'),
      answered('a1', 'a'),
      layout('t2', 'title', 'Before you start'),
      answered('q9'),
    ]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer q9')).toBeInTheDocument();
    expect(boxes()).toEqual([
      'Before you start',
      'Institution',
      'Before you start (continued)',
    ]);
  });

  it('says so when a form with sections has nothing to answer', async () => {
    answering([
      layout('n', 'section', 'Notes'),
      layout('n-i', 'instructions', 'Nothing to fill in.', { section: 'n' }),
    ]);

    renderDetails();
    await openForm();

    expect(
      await screen.findByText('No questions to show.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('application-form-boxes'),
    ).not.toBeInTheDocument();
  });

  it('leaves out a part with nothing to answer', async () => {
    answering([
      layout('a', 'section', 'Institution'),
      answered('a1', 'a'),
      layout('b', 'section', 'Notes', { user_guidance: 'Read this.' }),
      layout('b-i', 'instructions', 'Nothing to fill in.', { section: 'b' }),
      layout('t', 'title', 'Closing', { user_guidance: 'Thank you.' }),
    ]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer a1')).toBeInTheDocument();
    expect(boxes()).toEqual(['Institution']);
    expect(screen.queryByText('Read this.')).not.toBeInTheDocument();
  });

  it('shows a form without sections as a list, without boxes', async () => {
    answering([answered('q1'), answered('q2')]);

    renderDetails();
    await openForm();

    expect(await screen.findByText('Answer q2')).toBeInTheDocument();
    expect(
      screen.queryByTestId('application-form-boxes'),
    ).not.toBeInTheDocument();
  });
});
