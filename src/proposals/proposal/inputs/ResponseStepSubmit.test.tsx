import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsCompleteWorkflowStep,
  proposalProposalsStepChecklistResponsesList,
  proposalProposalsStepChecklistRetrieve,
  proposalProposalsStepInputsList,
  proposalProposalsSubmitStepChecklistAnswers,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { answerSubmitErrors } from '../StepChecklistSection';

import { StepInputsSection } from './StepInputsSection';

const proposal = { uuid: 'proposal-1', name: 'Proposal' } as any;

const step = {
  uuid: 'instance-response',
  call_step_uuid: 'step-response',
  step: 'response_to_reviews',
  step_name: 'Response to reviews',
  kind: 'applicant_action',
  outcome_set: 'submitted',
  allowed_outcomes: ['submitted'],
  status: 'active',
  input_step_uuids: [],
  checklist_status: { has_checklist: true, unanswered_required_count: 0 },
} as any;

const question = (existing_answer: unknown = null) => ({
  uuid: 'q-reply',
  description: 'Response to the scientific evaluation',
  question_type: 'text_area',
  required: false,
  existing_answer,
});

const page = (data: any) => Promise.resolve({ data }) as any;

const checklist = (existing_answer: unknown = null) =>
  page({
    questions: [question(existing_answer)],
    completion: { is_completed: false, completion_percentage: 0 },
  });

const renderStep = (props: { step?: any; isApplicant?: boolean } = {}) =>
  renderWithProviders(
    <StepInputsSection
      proposal={proposal}
      steps={[props.step ?? step]}
      isApplicant={props.isApplicant ?? true}
    />,
  );

const typeReply = async (text: string) => {
  const field = await screen.findByRole('textbox');
  await userEvent.type(field, text);
};

const submitResponse = () =>
  userEvent.click(screen.getByRole('button', { name: /Submit response/ }));

describe('Submitting an applicant step with a form', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsStepInputsList).mockImplementation(() =>
      page([]),
    );
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockImplementation(() =>
      checklist(),
    );
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockImplementation(
      () => page([]),
    );
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockImplementation(
      () => page({ detail: 'Answers submitted successfully' }),
    );
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockImplementation(() =>
      page({}),
    );
  });

  it('saves the answers typed but not saved, then completes the step', async () => {
    renderStep();
    await typeReply('We will scale to 512 nodes.');
    await submitResponse();

    await waitFor(() =>
      expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalledWith({
        path: { uuid: 'proposal-1' },
        body: { step_uuid: 'instance-response', outcome: 'submitted' },
      }),
    );
    expect(proposalProposalsSubmitStepChecklistAnswers).toHaveBeenCalledWith({
      path: { uuid: 'proposal-1' },
      query: { step_uuid: 'step-response' },
      body: [
        {
          question_uuid: 'q-reply',
          answer_data: 'We will scale to 512 nodes.',
        },
      ],
    });
    expect(
      vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mock
        .invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(proposalProposalsCompleteWorkflowStep).mock
        .invocationCallOrder[0],
    );
  });

  it('says the answers are saved with the response before submitting', async () => {
    renderStep();
    await typeReply('Reply');
    await submitResponse();
    expect(useModal().confirm).toHaveBeenCalledWith(
      'Submit response',
      'Submit your response? The answers in the form are saved with it, and it cannot be changed afterwards.',
    );
  });

  it('neither saves nor submits when the applicant cancels', async () => {
    vi.mocked(useModal().confirm).mockRejectedValueOnce(undefined);
    renderStep();
    await typeReply('Reply');
    await submitResponse();
    expect(proposalProposalsSubmitStepChecklistAnswers).not.toHaveBeenCalled();
    expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();
  });

  const refusal = {
    non_field_errors: ['Response to the scientific evaluation: too long.'],
  };

  it.each([
    // What the backend sends: the refused answers keyed by position.
    ['keyed by position', { '0': refusal }],
    ['listed', [refusal]],
  ])(
    'does not complete the step when the answers are refused (%s), and shows why',
    async (_, data) => {
      vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockImplementation(
        () => Promise.reject({ status: 400, data }) as any,
      );
      renderStep();
      await typeReply('Reply');
      await submitResponse();

      expect(
        await screen.findByText(
          'Response to the scientific evaluation: too long.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          'The answers were not saved: correct the answers marked.',
        ),
      ).toBeInTheDocument();
      expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();
    },
  );

  it('does not complete the step when saving fails on the server', async () => {
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockImplementation(
      () => Promise.reject({ status: 500 }) as any,
    );
    renderStep();
    await typeReply('Reply');
    await submitResponse();

    expect(
      await screen.findByText('Unable to save checklist answers.'),
    ).toBeInTheDocument();
    expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();
  });

  it('keeps Save answers for a draft, without completing the step', async () => {
    renderStep();
    await typeReply('Draft');
    await userEvent.click(screen.getByRole('button', { name: /Save answers/ }));

    await waitFor(() =>
      expect(proposalProposalsSubmitStepChecklistAnswers).toHaveBeenCalled(),
    );
    expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();
  });

  it('keeps Submit response disabled while a required question is unanswered', async () => {
    renderStep({
      step: {
        ...step,
        checklist_status: { has_checklist: true, unanswered_required_count: 1 },
      },
    });
    await screen.findByRole('textbox');
    expect(
      screen.getByRole('button', { name: /Submit response/ }),
    ).toBeDisabled();
  });

  it('asks before leaving the page with answers not saved', async () => {
    const onBefore = vi.mocked(useRouter().transitionService.onBefore);
    renderStep();
    await screen.findByRole('textbox');
    expect(onBefore).not.toHaveBeenCalled();

    await typeReply('Unsaved');
    expect(onBefore).toHaveBeenCalledWith(
      { exiting: 'home' },
      expect.any(Function),
    );
  });
});

describe('A completed applicant step with nothing in its form', () => {
  const completed = { ...step, status: 'completed', outcome: 'submitted' };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsStepInputsList).mockImplementation(() =>
      page([]),
    );
  });

  it('tells the applicant it was submitted without a response', async () => {
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockImplementation(() =>
      checklist(),
    );
    renderStep({ step: completed });
    expect(
      await screen.findAllByText('Submitted without a response'),
    ).not.toHaveLength(0);
    expect(
      screen.queryByText('The response has been submitted.'),
    ).not.toBeInTheDocument();
  });

  it('shows the applicant the answers they submitted', async () => {
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockImplementation(() =>
      checklist({ answer_data: 'Our reply.' }),
    );
    renderStep({ step: completed });
    expect(
      await screen.findByText('The response has been submitted.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Submitted without a response'),
    ).not.toBeInTheDocument();
  });

  it('tells staff it was submitted without a response', async () => {
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockImplementation(
      () =>
        page([
          {
            uuid: 'c-1',
            status: 'submitted',
            contributor_full_name: 'Applicant',
            answers: [],
          },
        ]),
    );
    renderStep({ step: completed, isApplicant: false });
    expect(
      await screen.findAllByText('Submitted without a response'),
    ).not.toHaveLength(0);
  });

  it('says nothing of the response to staff when it could not be read', async () => {
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockImplementation(
      () => Promise.reject({ status: 500 }) as any,
    );
    renderStep({ step: completed, isApplicant: false });
    expect(
      await screen.findByText('The response has been submitted.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(proposalProposalsStepChecklistResponsesList).toHaveBeenCalled(),
    );
    expect(
      screen.queryByText('Submitted without a response'),
    ).not.toBeInTheDocument();
  });

  it('shows staff the response the applicant gave', async () => {
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockImplementation(
      () =>
        page([
          {
            uuid: 'c-1',
            status: 'submitted',
            contributor_full_name: 'Applicant',
            answers: [
              {
                question_uuid: 'q-reply',
                question_description: 'Response to the scientific evaluation',
                answer_display: 'Our reply.',
              },
            ],
          },
        ]),
    );
    renderStep({ step: completed, isApplicant: false });
    expect(await screen.findByText('Our reply.')).toBeInTheDocument();
    expect(
      screen.queryByText('Submitted without a response'),
    ).not.toBeInTheDocument();
  });
});

describe('answerSubmitErrors', () => {
  const answers = [{ question_uuid: 'a' }, { question_uuid: 'b' }];

  it('puts each refused answer under its own question', () => {
    expect(
      answerSubmitErrors(
        { status: 400, data: [{}, { non_field_errors: ['B: too long.'] }] },
        answers,
      ),
    ).toEqual({
      compliance_b: 'B: too long.',
      'FINAL_FORM/form-error':
        'The answers were not saved: correct the answers marked.',
    });
  });

  it('shows a refusal of a question the form hides above the form', () => {
    expect(
      answerSubmitErrors(
        { status: 400, data: [{}, { non_field_errors: ['B: too long.'] }] },
        answers,
        (field) => field !== 'compliance_b',
      ),
    ).toEqual({ 'FINAL_FORM/form-error': 'B: too long.' });
  });

  it('reads answers refused by position, as the backend keys them', () => {
    expect(
      answerSubmitErrors(
        { status: 400, data: { '1': { non_field_errors: ['B: too long.'] } } },
        answers,
      ),
    ).toEqual({
      compliance_b: 'B: too long.',
      'FINAL_FORM/form-error':
        'The answers were not saved: correct the answers marked.',
    });
  });

  it('shows a refusal keyed past the answers sent above the form', () => {
    expect(
      answerSubmitErrors(
        { status: 400, data: { '2': { non_field_errors: ['Gone.'] } } },
        answers,
      ),
    ).toEqual({ 'FINAL_FORM/form-error': 'Gone.' });
  });

  it('reads a body keyed by anything but positions as about the whole form', () => {
    expect(
      answerSubmitErrors(
        {
          status: 400,
          data: { '0': ['A: too long.'], non_field_errors: ['Not open.'] },
        },
        answers,
      ),
    ).toEqual({ 'FINAL_FORM/form-error': 'A: too long. Not open.' });
  });

  it('reads a list of bare messages as about the whole form', () => {
    expect(
      answerSubmitErrors({ status: 400, data: ['Not open.'] }, answers),
    ).toEqual({ 'FINAL_FORM/form-error': 'Not open.' });
  });

  it('shows a refusal of the whole form under it', () => {
    expect(
      answerSubmitErrors(
        { status: 403, data: { detail: 'It is no longer open.' } },
        answers,
      ),
    ).toEqual({ 'FINAL_FORM/form-error': 'It is no longer open.' });
  });
});
