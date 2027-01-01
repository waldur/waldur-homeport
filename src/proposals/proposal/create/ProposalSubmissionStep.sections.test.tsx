import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsChecklistRetrieve,
  proposalProposalsSubmit,
  proposalProposalsSubmitAnswers,
  proposalProposalsUpdateProjectDetails,
} from 'waldur-js-client';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ProposalSubmissionStep } from './ProposalSubmissionStep';

// The real cards and sidebar; the other sections are stand-ins, as in
// ProposalSubmissionStep.compliance.test.tsx.
vi.mock('./ProposalDetailsOverviewStep', () => ({
  ProposalDetailsOverviewStep: () => null,
}));
vi.mock('./ProjectDetailsStep', () => ({ ProjectDetailsStep: () => null }));
vi.mock('./ProposalTeamStep', () => ({ ProposalTeamStep: () => null }));
vi.mock('./resource-requests-step/FormResourceRequestsStep', () => ({
  FormResourceRequestsStep: () => null,
}));
vi.mock('waldur-proposals/src/useProposalResourceRows', () => ({
  useProposalResourceRows: () => ({ data: undefined }),
}));
// Submits whatever the stand-ins leave incomplete.
vi.mock('waldur-form', async (original) => ({
  ...(await original<typeof import('waldur-form')>()),
  FloatingSubmitButton: ({ label }) => <button type="submit">{label}</button>,
}));
vi.mock('waldur-ui', async (original) => {
  const ui = await original<typeof import('waldur-ui')>();
  return {
    ...ui,
    StepNav: ({ steps, onSelect }) => (
      <nav aria-label="Progress">
        {ui.getStepNavItems(steps).map((item) => (
          <button
            type="button"
            key={item.key}
            onClick={() => onSelect?.(item.key)}
          >
            {item.title}
          </button>
        ))}
      </nav>
    ),
  };
});
vi.mock('@/form/TosNotification', () => ({ TosNotification: () => null }));

const proposal = {
  uuid: 'p1',
  call_uuid: 'c1',
  state: 'draft',
  name: 'Proposal',
  description: '',
  project_summary: '',
  science_fields: [],
  can_submit: { can_submit: true, error: null },
};

const question = (uuid: string, extra = {}) => ({
  uuid,
  description: `Question ${uuid}`,
  question_type: 'text_input',
  required: false,
  dependencies_info: null,
  existing_answer: null,
  ...extra,
});
const section = (uuid: string, extra = {}) =>
  question(uuid, {
    description: `Section ${uuid}`,
    question_type: 'section',
    ...extra,
  });
const onlyIf = (uuid: string) => ({
  dependencies_info: {
    logic: 'and',
    conditions: [
      {
        question_uuid: uuid,
        question_description: `Question ${uuid}`,
        operator: 'equals',
        required_value: 'yes',
      },
    ],
  },
});

// Three sections; the last is shown by an answer in the first.
const FORM = [
  section('A'),
  question('a1', { section: 'A', required: true }),
  question('a2', { section: 'A' }),
  section('B'),
  question('b1', { section: 'B', required: true }),
  section('C', onlyIf('a2')),
  question('c1', {
    section: 'C',
    required: true,
    existing_answer: { answer_data: 'kept' },
  }),
];

const mockChecklist = (questions) =>
  vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
    data: { checklist: { name: 'Eligibility' }, questions },
  } as any);

const renderWith = (questions, changes = {}) => {
  mockChecklist(questions);
  renderWithProviders(
    <ProposalSubmissionStep
      proposal={{ ...proposal, ...changes }}
      refetch={vi.fn()}
    />,
  );
};

const progress = () => screen.getByRole('navigation', { name: 'Progress' });
const progressEntries = () =>
  within(progress())
    .getAllByRole('button')
    .map((entry) => entry.textContent);
// A card's header toggle; its Progress entry is outside the form's cards.
const card = (title: string) =>
  screen
    .queryAllByRole('button', { name: new RegExp(`^${title}`) })
    .find((button) => button.hasAttribute('aria-expanded'));
const isOpen = (title: string) =>
  card(title).getAttribute('aria-expanded') === 'true';
const stillNeeded = () =>
  within(screen.getByTestId('missing-answers'))
    .getAllByRole('button')
    .map((item) => item.textContent);

describe('a call form with sections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The open cards are mirrored into the URL, which the test page's
    // history does not take.
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {});
  });

  it('has a card and a Progress entry per section shown, and no wrapper', async () => {
    renderWith(FORM);
    await waitFor(() => expect(card('Section A')).toBeInTheDocument());

    expect(progressEntries()).toEqual([
      'Details overview',
      'Project details',
      'Section A',
      'Section B',
      'Resource requests',
      'Project team',
    ]);
    expect(card('Section B')).toBeInTheDocument();
    expect(screen.queryByText('Application form')).toBeNull();
  });

  it('keeps the single card for a form without sections', async () => {
    renderWith([question('a1', { required: true })]);
    await waitFor(() => expect(card('Application form')).toBeInTheDocument());
    expect(progressEntries()).toContain('Application form');
    expect(progressEntries()).not.toContain('Eligibility');
  });

  it('counts each card on its own', async () => {
    renderWith([
      section('A'),
      question('a1', {
        section: 'A',
        required: true,
        existing_answer: { answer_data: 'x' },
      }),
      section('B'),
      question('b1', { section: 'B', required: true }),
      question('b2', { section: 'B', required: true }),
      section('C'),
      question('c1', { section: 'C' }),
    ]);
    expect(
      await screen.findByText('1/1 required answered'),
    ).toBeInTheDocument();
    expect(screen.getByText('0/2 required answered')).toBeInTheDocument();
    expect(screen.getByText('Optional · 0/1 answered')).toBeInTheDocument();
    // The missing answers of the cards, not the cards themselves.
    expect(
      stillNeeded().filter((text) => /Section|Question/.test(text)),
    ).toEqual(['Question b1', 'Question b2']);
  });

  it('shows and hides a section as the applicant types, keeping its answer', async () => {
    const user = userEvent.setup();
    renderWith(FORM);
    await waitFor(() => expect(card('Section A')).toBeInTheDocument());
    await user.click(card('Section A'));
    const trigger = screen.getByRole('textbox', { name: 'Question a2' });

    await user.type(trigger, 'yes');
    expect(card('Section C')).toBeInTheDocument();
    expect(progressEntries()).toContain('Section C');
    expect(
      screen.getByRole('textbox', { name: 'Question c1', hidden: true }),
    ).toHaveValue('kept');

    await user.type(trigger, '!');
    expect(card('Section C')).toBeUndefined();
    expect(progressEntries()).not.toContain('Section C');

    await user.type(trigger, '{Backspace}');
    expect(
      screen.getByRole('textbox', { name: 'Question c1', hidden: true }),
    ).toHaveValue('kept');
  });

  it('shows text with nothing to answer, outside Progress', async () => {
    renderWith([
      question('t', {
        question_type: 'title',
        description: 'Before you start',
      }),
      ...FORM,
    ]);
    expect(
      await screen.findByRole('heading', { name: 'Before you start' }),
    ).toBeInTheDocument();
    expect(progressEntries()).not.toContain('Before you start');
  });

  describe('a card of text that an answer gives a question', () => {
    const form = (answer?: string) => [
      section('A'),
      question('a1', {
        section: 'A',
        existing_answer: answer ? { answer_data: answer } : null,
      }),
      section('T'),
      question('text', {
        section: 'T',
        question_type: 'instructions',
        description: 'Read this first',
      }),
      question('t1', { section: 'T', ...onlyIf('a1') }),
    ];

    it('stays open while the applicant answers', async () => {
      const user = userEvent.setup();
      renderWith(form());
      expect(await screen.findByText('Read this first')).toBeVisible();
      expect(card('Section T')).toBeUndefined();
      await user.click(card('Section A'));

      await user.type(
        screen.getByRole('textbox', { name: 'Question a1' }),
        'yes',
      );
      expect(isOpen('Section T')).toBe(true);
    });

    it('starts folded when a saved answer already shows the question', async () => {
      renderWith(form('yes'));
      await waitFor(() => expect(card('Section T')).toBeInTheDocument());
      expect(isOpen('Section T')).toBe(false);
    });
  });

  it('opens a card picked in Progress', async () => {
    const user = userEvent.setup();
    renderWith(FORM);
    await waitFor(() => expect(card('Section B')).toBeInTheDocument());
    expect(isOpen('Section B')).toBe(false);

    await user.click(
      within(progress()).getByRole('button', { name: 'Section B' }),
    );
    expect(isOpen('Section B')).toBe(true);
    expect(isOpen('Section A')).toBe(false);
  });

  it('opens the card of a missing answer and goes to its question', async () => {
    const user = userEvent.setup();
    renderWith(FORM);
    await waitFor(() => expect(card('Section B')).toBeInTheDocument());

    await user.click(
      within(screen.getByTestId('missing-answers')).getByRole('button', {
        name: 'Question b1',
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: 'Question b1' }),
      ).toHaveFocus(),
    );
    expect(isOpen('Section B')).toBe(true);
    expect(isOpen('Section A')).toBe(false);
  });

  it('opens the card of an answer the server refuses, and marks it there', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue({
      status: 400,
      0: { non_field_errors: ['Too vague'] },
    });
    renderWith(FORM);
    await waitFor(() => expect(card('Section B')).toBeInTheDocument());
    const ticksBefore = screen.queryAllByTestId('CheckCircleIcon').length;
    await user.click(card('Section B'));
    await user.type(
      screen.getByRole('textbox', { name: 'Question b1' }),
      'maybe',
    );
    await user.click(card('Section B'));
    expect(isOpen('Section B')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('Too vague')).toBeInTheDocument();
    await waitFor(() => expect(isOpen('Section B')).toBe(true));
    // Refused, so not stored: neither counted as answered nor ticked.
    expect(screen.queryByText('1/1 required answered')).toBeNull();
    expect(screen.queryAllByTestId('CheckCircleIcon')).toHaveLength(
      ticksBefore,
    );
    expect(isOpen('Section A')).toBe(false);
    // Only the answer changed is sent: the hidden section's, as stored, is
    // not sent again.
    expect(
      vi.mocked(proposalProposalsSubmitAnswers).mock.calls[0][0].body,
    ).toEqual([{ question_uuid: 'b1', answer_data: 'maybe' }]);
  });

  const refuseSubmitFor = (uuid: string) => {
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    vi.mocked(proposalProposalsSubmitAnswers).mockResolvedValue({} as any);
    vi.mocked(proposalProposalsSubmit).mockRejectedValue({
      status: 400,
      detail: 'Answer the required questions',
      unanswered_questions: [{ uuid, description: `Question ${uuid}` }],
    });
  };

  it('opens the card of an unanswered question without waiting for the form', async () => {
    const user = userEvent.setup();
    refuseSubmitFor('b1');
    renderWith(FORM);
    await waitFor(() => expect(card('Section B')).toBeInTheDocument());
    vi.mocked(proposalProposalsChecklistRetrieve).mockReturnValue(
      new Promise(() => {}) as any,
    );

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(isOpen('Section B')).toBe(true));
    expect(isOpen('Section A')).toBe(false);
  });

  it('says which file is over its page limit, in words that read alone', async () => {
    const user = userEvent.setup();
    const message = '“Project scope”: “plan.pdf” has 12 pages, limit 10.';
    refuseSubmitFor('b1');
    vi.mocked(proposalProposalsSubmit).mockRejectedValue({
      status: 400,
      compliance_checklist: [message],
    });
    renderWith(FORM);
    await waitFor(() => expect(card('Section B')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        `Not submitted: ${message}`,
      ),
    );
  });

  it('opens the card of a question added since the page loaded', async () => {
    const user = userEvent.setup();
    refuseSubmitFor('n1');
    renderWith(FORM);
    await waitFor(() => expect(card('Section A')).toBeInTheDocument());
    mockChecklist([
      ...FORM,
      section('N'),
      question('n1', { section: 'N', required: true }),
    ]);

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(isOpen('Section N')).toBe(true));
    expect(
      await screen.findByText('Answer this question to submit.'),
    ).toBeInTheDocument();
    expect(isOpen('Section A')).toBe(false);
  });

  describe('when changes are asked of a submitted proposal', () => {
    const unlocking = (...parts: string[]) => ({
      state: 'in_review',
      open_change_requests: [
        {
          uuid: 'r1',
          step_uuid: 's1',
          step_name: 'Review',
          message: 'Please correct',
          unlocked_parts: parts,
          due_at: null,
        },
      ],
    });

    it('reopens every card when they unlock the form', async () => {
      renderWith(FORM, unlocking('compliance'));
      await waitFor(() => expect(card('Section A')).toBeInTheDocument());
      expect(progressEntries()).toEqual([
        'Details overview',
        'Section A',
        'Section B',
      ]);
      expect(
        screen.getByText('You may edit: Application form.'),
      ).toBeInTheDocument();
    });

    it('leaves the cards out when they do not', async () => {
      renderWith(FORM, unlocking('team'));
      await waitFor(() =>
        expect(proposalProposalsChecklistRetrieve).toHaveBeenCalled(),
      );
      expect(progressEntries()).toEqual(['Details overview', 'Project team']);
      expect(card('Section A')).toBeUndefined();
    });

    it('names the single card of a form without sections from the start', async () => {
      renderWith([question('a1')], unlocking('compliance'));
      const notice = 'You may edit: Application form.';
      expect(card('Application form')).toBeUndefined();
      expect(screen.getByText(notice)).toBeInTheDocument();
      await waitFor(() => expect(card('Application form')).toBeInTheDocument());
      expect(screen.getByText(notice)).toBeInTheDocument();
    });
  });
});
