import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  proposalProposalsChecklistRetrieve,
  proposalProposalsSubmitAnswers,
  proposalProposalsUploadAnswerFile,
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
vi.mock('waldur-proposals/src/useProposalResourceRows', () => ({
  useProposalResourceRows: () => ({ data: undefined }),
}));
vi.mock('waldur-form', async (original) => ({
  ...(await original<typeof import('waldur-form')>()),
  FloatingSubmitButton: ({ label, errors }) => (
    <button type="submit" title={errors?.join(' ')}>
      {label}
    </button>
  ),
}));
// The Progress panel's entries, each findable by its step id.
vi.mock('waldur-ui', async (original) => {
  const ui = await original<typeof import('waldur-ui')>();
  return {
    ...ui,
    StepNav: ({ steps }) => (
      <div data-testid="progress">
        {ui.getStepNavItems(steps).map((item) => (
          <div key={item.key} data-testid={`tab-${item.key}`}>
            {item.title}
          </div>
        ))}
      </div>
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
    expect(stillNeeded()).not.toContain('Application form');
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
    expect(submitReasons()).not.toContain('Application form');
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

/** upload_answer_file's answer for a file: its stored entry, how many
 * unsaved uploads the question keeps, and those it discarded. */
const uploadedAs = (
  name: string,
  {
    limit = 1,
    discarded = [],
  }: { limit?: number | null; discarded?: any[] } = {},
) => ({ data: { ...storedFile(name), limit, discarded } }) as any;

const planInitial = () => screen.getByTestId('plan-initial').textContent;
const planValue = () => screen.getByTestId('plan-value').textContent;

/**
 * The checklist as the backend returns it: first as loaded, and once
 * submit_answers has taken the answers, with what it was sent. Each file
 * picked is stored by upload_answer_file under its own name.
 */
const renderWithFileQuestion = (question: ReturnType<typeof fileQuestion>) => {
  const checklist = (answers: Record<string, unknown>) => ({
    data: {
      questions: [question, outcomes].map((item) => ({
        ...item,
        existing_answer:
          answers[item.uuid] !== undefined
            ? { answer_data: answers[item.uuid] }
            : null,
      })),
    },
  });
  const stored: Record<string, unknown> = {};
  vi.mocked(proposalProposalsChecklistRetrieve).mockImplementation(() =>
    Promise.resolve(checklist({ ...stored }) as any),
  );
  vi.mocked(proposalProposalsSubmitAnswers).mockImplementation(
    ({ body }: any) => {
      body.forEach(({ question_uuid, answer_data }) => {
        stored[question_uuid] = answer_data ?? undefined;
      });
      return Promise.resolve({} as any);
    },
  );
  vi.mocked(proposalProposalsUploadAnswerFile).mockImplementation(
    ({ body }: any) => Promise.resolve(uploadedAs(body.file.name)),
  );
  return renderWithProviders(
    <ProposalSubmissionStep proposal={proposal} refetch={vi.fn()} />,
  );
};

const draftButton = () => screen.getByRole('button', { name: 'Save as draft' });
// What the last submit_answers sent for the file question.
const sentFileAnswer = () =>
  vi
    .mocked(proposalProposalsSubmitAnswers)
    .mock.lastCall[0].body.find(
      (answer: { question_uuid: string }) => answer.question_uuid === 'plan',
    )?.answer_data;
const uploadError = () => screen.queryByTestId('file-upload-error');
const replacedNotice = () => screen.queryByTestId('file-upload-replaced');

describe('a file picked for a checklist question', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The open sections are mirrored into the URL, which the test page's
    // history does not take.
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  it('is uploaded at once as multipart, and the answer names the stored file alone', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'));
    const file = pdf('plan.pdf');

    await user.upload(await screen.findByLabelText('Upload files'), file);

    expect(
      await screen.findByText('Uploaded, not saved yet'),
    ).toBeInTheDocument();
    expect(proposalProposalsUploadAnswerFile).toHaveBeenCalledTimes(1);
    expect(proposalProposalsUploadAnswerFile).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { uuid: 'p1' },
        body: { question_uuid: 'plan', file },
        // multipart: the browser sets the boundary.
        headers: { 'Content-Type': null },
        bodySerializer: expect.any(Function),
      }),
    );
    expect(planValue()).toBe('plan.pdf:stored');

    await user.click(draftButton());

    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledTimes(1),
    );
    expect(sentFileAnswer()).toEqual(storedFile('plan.pdf'));
    expect(await screen.findByText('Uploaded')).toBeInTheDocument();
    await waitFor(() => expect(draftButton()).toBeDisabled());
  });

  it('is not uploaded or sent again by the next save', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'));
    await user.upload(
      await screen.findByLabelText('Upload files'),
      pdf('plan.pdf'),
    );
    await screen.findByText('Uploaded, not saved yet');
    await user.click(draftButton());
    await waitFor(() => expect(draftButton()).toBeDisabled());

    await user.click(screen.getByRole('button', { name: /Application form/ }));
    await user.type(screen.getByRole('textbox', { name: 'Outcomes' }), 'More');
    await user.click(draftButton());

    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledTimes(2),
    );
    expect(
      vi.mocked(proposalProposalsSubmitAnswers).mock.lastCall[0].body,
    ).toEqual([{ question_uuid: 'text', answer_data: 'More' }]);
    expect(proposalProposalsUploadAnswerFile).toHaveBeenCalledTimes(1);
  });

  it('uploads each file of a multiple files answer on its own', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('multiple_files'));

    await user.upload(await screen.findByLabelText('Upload files'), [
      pdf('plan.pdf'),
      pdf('budget.pdf'),
    ]);

    await waitFor(() =>
      expect(planValue()).toBe('plan.pdf:stored,budget.pdf:stored'),
    );
    expect(proposalProposalsUploadAnswerFile).toHaveBeenCalledTimes(2);
    expect(
      vi
        .mocked(proposalProposalsUploadAnswerFile)
        .mock.calls.map(([options]: any) => options.body.file.name),
    ).toEqual(['plan.pdf', 'budget.pdf']);

    await user.click(draftButton());

    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledTimes(1),
    );
    expect(sentFileAnswer()).toEqual([
      storedFile('plan.pdf'),
      storedFile('budget.pdf'),
    ]);
    await waitFor(() =>
      expect(screen.getAllByText('Uploaded')).toHaveLength(2),
    );
    expect(planInitial()).toBe('plan.pdf:stored,budget.pdf:stored');
  });

  it('says which earlier unsaved files an upload replaced, and drops them', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('multiple_files'));
    const uploader = await screen.findByLabelText('Upload files');
    await user.upload(uploader, [pdf('a.pdf'), pdf('b.pdf')]);
    await waitFor(() => expect(planValue()).toBe('a.pdf:stored,b.pdf:stored'));
    vi.mocked(proposalProposalsUploadAnswerFile).mockResolvedValueOnce(
      uploadedAs('c.pdf', {
        limit: 2,
        discarded: [{ stored_file_id: 'id-a.pdf', name: 'a.pdf' }],
      }),
    );

    await user.upload(uploader, pdf('c.pdf'));

    await waitFor(() => expect(planValue()).toBe('b.pdf:stored,c.pdf:stored'));
    expect(replacedNotice()).toHaveTextContent(
      '1 earlier file (“a.pdf”) was replaced by this upload: this question keeps at most 2 unsaved file(s).',
    );
    expect(uploadError()).toBeNull();
  });

  it('shows the reason the backend refused a file under its question', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'));
    const message = 'Project plan: “plan.pdf” is 12.0 MB; the limit is 10 MB.';
    vi.mocked(proposalProposalsUploadAnswerFile).mockRejectedValueOnce({
      file: message,
      data: { file: message },
      status: 400,
    });

    await user.upload(
      await screen.findByLabelText('Upload files'),
      pdf('plan.pdf'),
    );

    await waitFor(() => expect(uploadError()).toHaveTextContent(message));
    expect(planValue()).toBe('');
    expect(screen.queryByText('plan.pdf')).not.toBeInTheDocument();
  });

  it('stays unsaved when the answers are refused', async () => {
    const user = userEvent.setup();
    renderWithFileQuestion(fileQuestion('file'));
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
    await screen.findByText('Uploaded, not saved yet');

    await user.click(draftButton());

    expect(await screen.findByText('Not a PDF.')).toBeInTheDocument();
    expect(screen.getByText('Uploaded, not saved yet')).toBeInTheDocument();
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
      screen.getByRole('button', { name: /Application form/ }),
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
    await user.click(screen.getByRole('button', { name: /Application form/ }));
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
    // A file another upload replaced since it was picked, say.
    const message =
      "“plan.pdf”: replaced by a newer upload to the question 'Question f', which keeps at most 1 unsaved file(s). Send the newer upload, or upload this file again.";
    refuseFirstAnswer(message);
    vi.mocked(proposalProposalsUploadAnswerFile).mockResolvedValue(
      uploadedAs('plan.pdf'),
    );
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
    await user.click(screen.getByRole('button', { name: /Application form/ }));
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
    await user.click(screen.getByRole('button', { name: /Application form/ }));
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
      await screen.findByRole('button', { name: /Application form/ }),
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
    // The answer kept as it is stored is not sent again.
    expect(sent).toHaveLength(3);
    expect(sent).toEqual(
      expect.arrayContaining([
        { question_uuid: 'text', answer_data: null },
        { question_uuid: 'number', answer_data: null },
        { question_uuid: 'plan', answer_data: null },
      ]),
    );
  });
});

describe('a save that never reaches the server', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
  });

  it('says the changes could not be sent, not "Failed to fetch"', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    renderWith([question('a', false)]);
    await user.click(
      await screen.findByRole('button', { name: /Application form/ }),
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Question a' }),
      'an answer',
    );

    await user.click(draftButton());

    const { showError, showErrorResponse } = useNotify();
    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith(
        'The changes could not be sent. Check your connection and try again.',
      ),
    );
    expect(showErrorResponse).not.toHaveBeenCalled();
  });
});

describe('an answer filled in from the profile', () => {
  it('is saved as left blank once cleared', async () => {
    vi.clearAllMocks();
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
    vi.mocked(proposalProposalsSubmitAnswers).mockResolvedValue({} as any);
    const user = userEvent.setup();
    renderWith([
      { ...question('job', false), autofill_value: 'Researcher' },
      { ...question('mail', false), autofill_value: 'ada@example.com' },
    ]);
    await screen.findByText('Optional · 2/2 answered');
    if (!screen.queryByDisplayValue('Researcher')) {
      await user.click(
        screen.getByRole('button', { name: /Application form/ }),
      );
    }

    await user.clear(await screen.findByDisplayValue('Researcher'));
    await user.click(draftButton());

    await waitFor(() =>
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledTimes(1),
    );
    expect(
      vi.mocked(proposalProposalsSubmitAnswers).mock.lastCall[0].body,
    ).toEqual([
      { question_uuid: 'mail', answer_data: 'ada@example.com' },
      { question_uuid: 'job', answer_data: null },
    ]);
  });
});
