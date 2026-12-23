import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsStepChecklistRetrieve,
  proposalProposalsSubmitStepChecklistAnswers,
} from 'waldur-js-client';

import { withAutofillValues } from 'waldur-proposals';

import { renderWithProviders } from '@/test/harness';

import {
  ChecklistQuestions,
  StepChecklistSection,
} from './StepChecklistSection';

const questions = [
  { uuid: 'title', description: 'Individual report', question_type: 'title' },
  {
    uuid: 'assessment',
    description: 'Assessment of the proposal',
    question_type: 'text_area',
    required: true,
  },
  { uuid: 'scores', description: 'Scores', question_type: 'section' },
  {
    uuid: 'excellence',
    description: 'Score: Excellence',
    question_type: 'number',
    required: true,
    section: 'scores',
  },
  {
    uuid: 'impact',
    description: 'Score: Impact',
    question_type: 'number',
    section: 'scores',
    dependencies_info: {
      logic: 'and',
      conditions: [
        {
          question_description: 'Score: Excellence',
          operator: 'equals',
          required_value: 5,
        },
      ],
    },
  },
];

const renderQuestions = (values: Record<string, unknown>) =>
  renderWithProviders(
    <Form onSubmit={() => undefined} initialValues={values}>
      {() => (
        <ChecklistQuestions questions={questions} values={values} canEdit />
      )}
    </Form>,
  );

describe('ChecklistQuestions', () => {
  it('lays out a step form with its title and section', () => {
    renderQuestions({ compliance_excellence: 5 });
    expect(screen.getByTestId('checklist-title')).toHaveTextContent(
      'Individual report',
    );
    const section = within(screen.getByRole('region', { name: 'Scores' }));
    expect(section.getByText('Score: Excellence')).toBeInTheDocument();
    expect(section.getByText('Score: Impact')).toBeInTheDocument();
    expect(section.queryByText('Assessment of the proposal')).toBeNull();
    // No field is drawn for the title or the section.
    expect(screen.queryAllByRole('textbox')).toHaveLength(1);
  });

  it('keeps a question in a section hidden until its condition is met', () => {
    renderQuestions({ compliance_excellence: 3 });
    expect(screen.getByText('Score: Excellence')).toBeInTheDocument();
    expect(screen.queryByText('Score: Impact')).toBeNull();
  });
});

describe('an answer filled in from an earlier step', () => {
  const score = {
    uuid: 'score',
    description: 'Final score',
    question_type: 'number',
    prefill: { answer_data: 5, step_name: 'Report' },
  };
  const renderScore = (canEdit: boolean) => {
    const values = withAutofillValues([score], {});
    renderWithProviders(
      <Form onSubmit={() => undefined} initialValues={values}>
        {() => (
          <ChecklistQuestions
            questions={[score]}
            values={values}
            canEdit={canEdit}
          />
        )}
      </Form>,
    );
  };

  it('says where it comes from, until it is changed', async () => {
    const user = userEvent.setup();
    renderScore(true);
    expect(screen.getByTestId('question-prefilled')).toHaveTextContent(
      'Report',
    );
    await user.type(screen.getByRole('spinbutton'), '0');
    expect(screen.queryByTestId('question-prefilled')).toBeNull();
  });

  it('says nothing to a reader', () => {
    renderScore(false);
    expect(screen.queryByTestId('question-prefilled')).toBeNull();
  });

  it('never replaces an answer given', () => {
    expect(withAutofillValues([score], { compliance_score: 0 })).toEqual({
      compliance_score: 0,
    });
  });
});

describe('saving a form filled in from an earlier step', () => {
  const score = {
    uuid: 'score',
    description: 'Final score',
    question_type: 'number',
    prefill: { answer_data: 5, step_name: 'Report' },
  };
  const renderForm = (proposal: string, questions: object[]) => {
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
      data: {
        completion: { is_completed: false, completion_percentage: 0 },
        questions,
      },
    } as any);
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockReset();
    vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mockResolvedValue({
      data: {},
    } as any);
    renderWithProviders(
      <StepChecklistSection
        proposal={{ uuid: proposal } as any}
        step={{ step: 'decision', checklist_status: { has_checklist: true } }}
        canEdit
        embedded
      />,
    );
  };
  const save = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Save answers' }));
    await waitFor(() =>
      expect(proposalProposalsSubmitStepChecklistAnswers).toHaveBeenCalled(),
    );
    return vi.mocked(proposalProposalsSubmitStepChecklistAnswers).mock
      .calls[0][0].body;
  };

  it('saves the answer taken over as it is', async () => {
    const user = userEvent.setup();
    renderForm('kept', [score]);
    expect(await screen.findByRole('spinbutton')).toHaveValue(5);
    expect(await save(user)).toEqual([
      { question_uuid: 'score', answer_data: 5 },
    ]);
  });

  it('saves an answer cleared as left blank, not to be filled in again', async () => {
    const user = userEvent.setup();
    renderForm('cleared', [score]);
    await user.clear(await screen.findByRole('spinbutton'));
    expect(await save(user)).toEqual([
      { question_uuid: 'score', answer_data: null },
    ]);
  });

  it('saves a profile value cleared as left blank', async () => {
    const user = userEvent.setup();
    renderForm('profile', [
      {
        uuid: 'job',
        description: 'Job title',
        question_type: 'text_input',
        autofill_value: 'Researcher',
      },
    ]);
    await user.clear(await screen.findByDisplayValue('Researcher'));
    expect(await save(user)).toEqual([
      { question_uuid: 'job', answer_data: null },
    ]);
  });

  it('leaves out the answer to a question not shown', async () => {
    const user = userEvent.setup();
    renderForm('hidden', [
      { uuid: 'note', description: 'Note', question_type: 'text_input' },
      {
        ...score,
        dependencies_info: {
          logic: 'and',
          conditions: [{ question_uuid: 'other', is_met: false }],
        },
      },
    ]);
    await user.type(await screen.findByRole('textbox'), 'Seen');
    expect(await save(user)).toEqual([
      { question_uuid: 'note', answer_data: 'Seen' },
    ]);
  });
});

describe('a form with every question hidden', () => {
  it('says so and offers nothing to save', async () => {
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
      data: {
        completion: { is_completed: true, completion_percentage: 100 },
        questions: [
          {
            uuid: 'results',
            description: 'Benchmark results',
            question_type: 'text_input',
            required: true,
            dependencies_info: {
              logic: 'and',
              conditions: [{ question_uuid: 'other', is_met: false }],
            },
          },
        ],
      },
    } as any);
    renderWithProviders(
      <StepChecklistSection
        proposal={{ uuid: 'proposal' } as any}
        step={{ step: 'final', checklist_status: { has_checklist: true } }}
        canEdit
        embedded
        renderActions={() => <button>Submit response</button>}
      />,
    );
    expect(
      await screen.findByText('No question of this form applies here.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Benchmark results')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save answers' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Submit response' }),
    ).toBeInTheDocument();
  });
});
