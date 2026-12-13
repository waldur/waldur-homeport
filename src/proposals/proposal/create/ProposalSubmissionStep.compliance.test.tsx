import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  proposalProposalsChecklistRetrieve,
  proposalProposalsSubmitAnswers,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ProposalSubmissionStep } from './ProposalSubmissionStep';

// The real steps, compliance header and sidebar; the other sections are
// stand-ins, so only the checklist decides what changes between the cases.
// The overview stand-in shows the file answer of the file question cases as
// the form holds it, starting value and current one: each file by its name
// and whether it is stored.
vi.mock('./ProposalDetailsOverviewStep', () => {
  const describeFiles = (value) =>
    (Array.isArray(value) ? value : value ? [value] : [])
      .map(
        (file) => `${file.name}:${file.stored_file_id ? 'stored' : 'pending'}`,
      )
      .join(',');
  return {
    ProposalDetailsOverviewStep: ({ params }) => {
      const { initialValues = {}, values = {} } = params.form.getState();
      return (
        <>
          <span data-testid="plan-initial">
            {describeFiles(initialValues.compliance_plan)}
          </span>
          <span data-testid="plan-value">
            {describeFiles(values.compliance_plan)}
          </span>
        </>
      );
    },
  };
});
vi.mock('./ProjectDetailsStep', () => ({ ProjectDetailsStep: () => null }));
vi.mock('./ProposalTeamStep', () => ({ ProposalTeamStep: () => null }));
vi.mock('./resource-requests-step/FormResourceRequestsStep', () => ({
  FormResourceRequestsStep: () => null,
}));
vi.mock('@/proposals/useProposalResourceRows', () => ({
  useProposalResourceRows: () => ({ data: undefined }),
}));
vi.mock('@/form/FloatingSubmitButton', () => ({
  FloatingSubmitButton: ({ label, errors }) => (
    <button type="submit" title={errors?.join(' ')}>
      {label}
    </button>
  ),
}));
// The Progress panel's entries, each findable by its step id.
vi.mock('@/navigation/ScrollSpyNav', () => ({
  ScrollSpyNav: ({ items }) => (
    <div data-testid="progress">
      {items.map((item) => (
        <div key={item.key} data-testid={`tab-${item.key}`}>
          {item.title}
        </div>
      ))}
    </div>
  ),
}));
vi.mock('@/form/TosNotification', () => ({ TosNotification: () => null }));
vi.mock('@/proposals/ProposalCostTotal', () => ({
  ProposalCostTotal: () => null,
}));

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

const question = (uuid: string, required: boolean) => ({
  uuid,
  description: `Question ${uuid}`,
  question_type: 'text_input',
  required,
  dependencies_info: null,
  existing_answer: null,
});

const renderWith = (questions) => {
  vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
    data: { questions },
  } as any);
  return renderWithProviders(
    <ProposalSubmissionStep proposal={proposal} refetch={vi.fn()} />,
  );
};

const ticksIn = (el: HTMLElement) =>
  within(el).queryAllByTestId('CheckCircleIcon');
// The checklist's tick in the Progress panel, and in its own header: the
// other sections render nothing, so any tick outside the panel is the
// checklist header's.
const progressTicks = () => ticksIn(screen.getByTestId('tab-step-compliance'));
const headerTicks = () =>
  screen.queryAllByTestId('CheckCircleIcon').length -
  ticksIn(screen.getByTestId('progress')).length;
const submitReasons = () =>
  screen.getByRole('button', { name: 'Submit' }).getAttribute('title') ?? '';
// What the sidebar lists under "Before you can submit", which the Submit
// tooltip points to.
const stillNeeded = () =>
  screen.queryByTestId('missing-answers')?.textContent ?? '';

describe('a compliance checklist without required questions', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is optional: no tick, and it does not hold back submitting', async () => {
    renderWith([question('a', false), question('b', false)]);

    expect(
      await screen.findByText('Optional · 0/2 answered'),
    ).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(headerTicks()).toBe(0);
    // The other sections stand in empty, so Submit is still refused, but not
    // for the checklist.
    expect(submitReasons()).toContain('Before you can submit');
    expect(stillNeeded()).toContain('Project details');
    expect(stillNeeded()).not.toContain('Compliance checklist');
  });

  it('does not tick even with every question answered', async () => {
    renderWith([
      { ...question('a', false), existing_answer: { answer_data: 'yes' } },
    ]);

    expect(
      await screen.findByText('Optional · 1/1 answered'),
    ).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(headerTicks()).toBe(0);
  });
});

describe('a compliance checklist with a required question', () => {
  beforeEach(() => vi.clearAllMocks());

  it('blocks submitting until the required question is answered', async () => {
    renderWith([question('a', true), question('b', false)]);

    expect(
      await screen.findByText('0/1 required answered'),
    ).toBeInTheDocument();
    expect(headerTicks()).toBe(0);
    expect(submitReasons()).toContain('Before you can submit');
    // Listed by its question rather than as a section.
    expect(stillNeeded()).toContain('Question a');
  });

  it('ticks once the required question is answered', async () => {
    renderWith([
      { ...question('a', true), existing_answer: { answer_data: 'yes' } },
      question('b', false),
    ]);

    expect(
      await screen.findByText('1/1 required answered'),
    ).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(1);
    expect(headerTicks()).toBe(1);
    expect(submitReasons()).not.toContain('Compliance checklist');
  });
});

const fileQuestion = (questionType: 'file' | 'multiple_files') => ({
  uuid: 'plan',
  description: 'Project plan',
  question_type: questionType,
  required: true,
  dependencies_info: null,
  existing_answer: null,
});

const outcomes = {
  uuid: 'text',
  description: 'Outcomes',
  question_type: 'text_input',
  required: false,
  dependencies_info: null,
  existing_answer: null,
};

const pdf = (name: string) =>
  new File(['%PDF-1.4'], name, { type: 'application/pdf' });

const storedFile = (name: string, id = `id-${name}`) => ({
  name,
  stored_file_id: id,
  mime_type: 'application/pdf',
  size: 8,
});

const planInitial = () => screen.getByTestId('plan-initial').textContent;
const planValue = () => screen.getByTestId('plan-value').textContent;

/** Resolves once `ready` holds, checked every few milliseconds. */
const until = (ready: () => boolean) =>
  new Promise<void>((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      if (ready()) resolve();
      else if (Date.now() - started > 3000) reject(new Error('timed out'));
      else setTimeout(check, 5);
    };
    check();
  });

/**
 * The checklist as the backend returns it, first as loaded (`loaded`) and,
 * once submit_answers has taken the answers, with what it stored for the
 * file question (`stored`; an Error fails the re-read).
 *
 * The save settles in one of two orders, by when the proposal refetch ends:
 * `afterReread` (as on the page, where it goes over the network) once the
 * form has taken the re-read checklist as its starting values, or `atOnce`
 * before React has drawn it.
 */
const renderWithFileQuestion = (
  question: ReturnType<typeof fileQuestion>,
  {
    loaded = null,
    stored,
    settles = 'afterReread',
  }: {
    loaded?: unknown;
    stored: unknown;
    settles?: 'afterReread' | 'atOnce';
  },
) => {
  const checklist = (answer: unknown) => ({
    data: {
      questions: [
        {
          ...question,
          existing_answer: answer ? { answer_data: answer } : null,
        },
        outcomes,
      ],
    },
  });
  vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue(
    checklist(loaded) as any,
  );
  vi.mocked(proposalProposalsSubmitAnswers).mockImplementation(() => {
    if (stored instanceof Error) {
      vi.mocked(proposalProposalsChecklistRetrieve).mockRejectedValue(stored);
    } else {
      vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue(
        checklist(stored) as any,
      );
    }
    return Promise.resolve({} as any);
  });
  const refetch = vi.fn(() =>
    settles === 'atOnce'
      ? Promise.resolve()
      : until(() => planInitial() === describeStored(stored)),
  );
  return renderWithProviders(
    <ProposalSubmissionStep proposal={proposal} refetch={refetch} />,
  );
};

// What the overview stand-in shows for a stored answer.
const describeStored = (stored: unknown) =>
  (Array.isArray(stored) ? stored : [stored])
    .map((file: any) => `${file.name}:stored`)
    .join(',');

const draftButton = () => screen.getByRole('button', { name: 'Save as draft' });
// What the last submit_answers sent for the file question.
const sentFileAnswer = () =>
  vi
    .mocked(proposalProposalsSubmitAnswers)
    .mock.lastCall[0].body.find(
      (answer: { question_uuid: string }) => answer.question_uuid === 'plan',
    )?.answer_data;

describe('a checklist file answer after Save as draft', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The open sections are mirrored into the URL, which the test page's
    // history does not take.
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  it('reads as uploaded, and is not sent again by the next save', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'), {
      stored: storedFile('plan.pdf'),
    });
    await user.upload(
      await screen.findByLabelText('Upload files'),
      pdf('plan.pdf'),
    );
    expect(await screen.findByText('Pending upload')).toBeInTheDocument();

    await user.click(draftButton());

    expect(await screen.findByText('Uploaded')).toBeInTheDocument();
    expect(screen.queryByText('Pending upload')).not.toBeInTheDocument();
    expect(sentFileAnswer()).toHaveProperty('content');
    await waitFor(() => expect(draftButton()).toBeDisabled());

    await user.click(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    );
    await user.type(screen.getByRole('textbox', { name: 'Outcomes' }), 'More');
    await user.click(draftButton());

    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledTimes(2),
    );
    expect(sentFileAnswer()).toEqual(storedFile('plan.pdf'));
  });

  it('reads as uploaded when the save settles before the form redraws', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'), {
      stored: storedFile('plan.pdf'),
      settles: 'atOnce',
    });
    await user.upload(
      await screen.findByLabelText('Upload files'),
      pdf('plan.pdf'),
    );

    await user.click(draftButton());

    expect(await screen.findByText('Uploaded')).toBeInTheDocument();
    await waitFor(() => expect(draftButton()).toBeDisabled());
  });

  it('reads as uploaded for every file of a multiple files answer', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('multiple_files'), {
      stored: [storedFile('plan.pdf'), storedFile('budget.pdf')],
    });
    await user.upload(await screen.findByLabelText('Upload files'), [
      pdf('plan.pdf'),
      pdf('budget.pdf'),
    ]);
    expect(await screen.findAllByText('Pending upload')).toHaveLength(2);

    await user.click(draftButton());

    await waitFor(() =>
      expect(screen.getAllByText('Uploaded')).toHaveLength(2),
    );
    expect(screen.queryByText('Pending upload')).not.toBeInTheDocument();
    await waitFor(() => expect(draftButton()).toBeDisabled());
  });

  it('keeps a file added while the save ran pending beside the stored one', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('multiple_files'), {
      stored: [storedFile('plan.pdf')],
    });
    // The save waits in submit_answers until the second file is added.
    let answersTaken: () => void = () => {};
    const store = vi
      .mocked(proposalProposalsSubmitAnswers)
      .getMockImplementation();
    vi.mocked(proposalProposalsSubmitAnswers).mockImplementation(
      (...args) =>
        new Promise((resolve) => {
          answersTaken = () => resolve(store(...args));
        }),
    );
    const uploader = await screen.findByLabelText('Upload files');
    await user.upload(uploader, pdf('plan.pdf'));
    await screen.findByText('plan.pdf');

    await user.click(draftButton());
    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalled(),
    );
    await user.upload(uploader, pdf('budget.pdf'));
    await screen.findByText('budget.pdf');
    answersTaken();

    await waitFor(() =>
      expect(planValue()).toBe('plan.pdf:stored,budget.pdf:pending'),
    );
    expect(planInitial()).toBe('plan.pdf:stored');
    await waitFor(() => expect(draftButton()).toBeEnabled());
  });

  it('stays as sent when the checklist cannot be read again', async () => {
    // A new version of a stored file, under the same name: the checklist
    // from before the save holds the old one.
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'), {
      loaded: storedFile('plan.pdf', 'id-old'),
      stored: new Error('Network Error'),
      settles: 'atOnce',
    });
    const { showSuccess } = useNotify();
    await screen.findByText('Uploaded');
    await user.upload(screen.getByLabelText('Upload files'), pdf('plan.pdf'));
    // The file is read in the background before it reaches the form.
    await waitFor(() => expect(planValue()).toBe('plan.pdf:pending'));

    await user.click(draftButton());

    await waitFor(() => expect(showSuccess).toHaveBeenCalled());
    expect(planValue()).toBe('plan.pdf:pending');
  });

  it('stays pending and unsaved when the answers are refused', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'), {
      stored: storedFile('plan.pdf'),
      settles: 'atOnce',
    });
    const body = { 0: { non_field_errors: ['Not a PDF.'] } };
    vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue({
      ...body,
      data: body,
      status: 400,
    });
    await user.upload(
      await screen.findByLabelText('Upload files'),
      pdf('plan.pdf'),
    );

    await user.click(draftButton());

    expect(await screen.findByText('Not a PDF.')).toBeInTheDocument();
    expect(screen.getByText('Pending upload')).toBeInTheDocument();
    expect(screen.queryByText('Uploaded')).not.toBeInTheDocument();
    // Still unsaved: Save as draft is offered again once this save ends.
    await waitFor(() => expect(draftButton()).toBeEnabled());
  });
});

describe('the missing answers under Submit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The open sections are mirrored into the URL, which the test page's
    // history does not take.
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  const missingList = () =>
    screen.getByRole('navigation', { name: 'Before you can submit' });
  // The questions listed, after the sections the stand-ins leave incomplete.
  const listedQuestions = () =>
    within(missingList())
      .getAllByRole('button')
      .map((item) => item.textContent)
      .filter((text) => text.startsWith('Question'));

  it('names each required question left unanswered', async () => {
    renderWith([
      question('a', true),
      question('b', false),
      { ...question('c', true), existing_answer: { answer_data: 'yes' } },
      question('d', true),
    ]);

    await screen.findByText('1/3 required answered');
    expect(listedQuestions()).toEqual(['Question a', 'Question d']);
  });

  it('opens the checklist and puts the focus on the question picked', async () => {
    const user = userEvent.setup();
    renderWith([question('a', true), question('d', true)]);
    await screen.findByText('0/2 required answered');

    await user.click(
      within(missingList()).getByRole('button', { name: 'Question d' }),
    );

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Question d' })).toHaveFocus(),
    );
    expect(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('drops a question from the list once it is answered', async () => {
    const user = userEvent.setup();
    renderWith([question('a', true), question('d', true)]);
    await screen.findByText('0/2 required answered');
    await user.click(
      within(missingList()).getByRole('button', { name: 'Question a' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Question a' })).toHaveFocus(),
    );

    await user.keyboard('an answer');

    expect(listedQuestions()).toEqual(['Question d']);
  });

  it('keeps listing an answer the field refuses, marked invalid', async () => {
    const user = userEvent.setup();
    renderWith([
      { ...question('a', true), question_type: 'number', max_value: 5 },
      question('d', true),
    ]);
    await screen.findByText('0/2 required answered');
    await user.click(
      within(missingList()).getByRole('button', { name: 'Question a' }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('spinbutton', { name: 'Question a' }),
      ).toHaveFocus(),
    );

    await user.keyboard('12');

    expect(listedQuestions()).toEqual([
      'Question aInvalid answer',
      'Question d',
    ]);
  });
});

describe('an answer the server refused on Save as draft', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  // submit_answers refuses the first answer sent, keyed by its position.
  const refuseFirstAnswer = (message: string) => {
    const body = { 0: { non_field_errors: [message] } };
    vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue({
      ...body,
      data: body,
      status: 400,
    });
  };
  const listedQuestions = () =>
    within(screen.getByRole('navigation', { name: 'Before you can submit' }))
      .getAllByRole('button')
      .map((item) => item.textContent)
      .filter((text) => text.startsWith('Question'));

  it('counts as invalid, not answered, until it is edited', async () => {
    const user = userEvent.setup();
    refuseFirstAnswer('Too long.');
    renderWith([
      question('a', true),
      { ...question('d', true), existing_answer: { answer_data: 'yes' } },
    ]);
    await screen.findByText('1/2 required answered');
    await user.click(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    );
    const answer = screen.getByRole('textbox', { name: 'Question a' });
    await user.type(answer, 'an answer');
    expect(screen.getByText('2/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    expect(screen.getByText('1/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(listedQuestions()).toEqual(['Question aInvalid answer']);

    await user.type(answer, ', shorter');

    expect(screen.queryByText('Too long.')).not.toBeInTheDocument();
    expect(screen.getByText('2/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(1);
    expect(stillNeeded()).not.toContain('Question a');
  });

  it('counts a refused file as invalid until it is removed', async () => {
    const user = userEvent.setup();
    const message = 'Project plan (PDF): “plan.pdf” has 4 pages, limit 3.';
    refuseFirstAnswer(message);
    renderWith([
      {
        ...question('f', true),
        question_type: 'file',
        allowed_file_types: ['.pdf'],
      },
    ]);
    await screen.findByText('0/1 required answered');
    await user.upload(
      screen.getByLabelText('Upload files'),
      new File(['%PDF-1.4'], 'plan.pdf', { type: 'application/pdf' }),
    );
    expect(await screen.findByText('plan.pdf')).toBeInTheDocument();
    expect(screen.getByText('1/1 required answered')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText('0/1 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(listedQuestions()).toEqual(['Question fInvalid answer']);

    await user.click(screen.getByRole('button', { name: 'Remove' }));

    // Left out now: missing, no longer invalid.
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(listedQuestions()).toEqual(['Question f']);
  });

  it('stays invalid when Submit is cancelled at its confirmation', async () => {
    const user = userEvent.setup();
    refuseFirstAnswer('Too long.');
    renderWith([
      question('a', false),
      { ...question('d', true), existing_answer: { answer_data: 'yes' } },
    ]);
    await screen.findByText('1/1 required answered');
    await user.click(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Question a' }),
      'an answer',
    );
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));
    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    vi.mocked(useModal().confirm).mockRejectedValueOnce(new Error('cancelled'));

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    await waitFor(() => expect(useModal().confirm).toHaveBeenCalled());
    expect(screen.getByText('Too long.')).toBeInTheDocument();
    expect(listedQuestions()).toEqual(['Question aInvalid answer']);
  });

  it('counts as invalid after a refused Submit too', async () => {
    const user = userEvent.setup();
    refuseFirstAnswer('Too long.');
    renderWith([
      question('a', true),
      { ...question('d', true), existing_answer: { answer_data: 'yes' } },
    ]);
    await screen.findByText('1/2 required answered');
    await user.click(
      screen.getByRole('button', { name: /Compliance checklist/ }),
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Question a' }),
      'an answer',
    );

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByText('Too long.')).toBeInTheDocument();
    expect(screen.getByText('1/2 required answered')).toBeInTheDocument();
    expect(progressTicks()).toHaveLength(0);
    expect(listedQuestions()).toEqual(['Question aInvalid answer']);
  });
});

describe('an answer cleared before Save as draft', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  const answered = (uuid: string, questionType: string, answer: unknown) => ({
    ...question(uuid, false),
    question_type: questionType,
    existing_answer: { answer_data: answer },
  });

  it('is sent as no answer, which deletes the stored one', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProposalsSubmitAnswers).mockResolvedValue({} as any);
    renderWith([
      answered('text', 'text_input', 'Old text'),
      answered('number', 'number', 42),
      answered('plan', 'file', storedFile('plan.pdf')),
      answered('kept', 'text_input', 'Kept'),
      question('blank', false),
    ]);
    await user.click(
      await screen.findByRole('button', { name: /Compliance checklist/ }),
    );

    await user.clear(screen.getByRole('textbox', { name: 'Question text' }));
    await user.clear(
      screen.getByRole('spinbutton', { name: 'Question number' }),
    );
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(draftButton());

    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledTimes(1),
    );
    const sent = vi.mocked(proposalProposalsSubmitAnswers).mock.lastCall[0]
      .body;
    expect(sent).toHaveLength(4);
    expect(sent).toEqual(
      expect.arrayContaining([
        { question_uuid: 'text', answer_data: null },
        { question_uuid: 'number', answer_data: null },
        { question_uuid: 'plan', answer_data: null },
        { question_uuid: 'kept', answer_data: 'Kept' },
      ]),
    );
  });
});
