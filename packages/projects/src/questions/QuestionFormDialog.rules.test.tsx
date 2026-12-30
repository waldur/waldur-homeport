import { renderWithProviders } from '@/test/harness';
import { openAndSelectOption } from '@/test/select';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checklistsAdminQuestionDependenciesList,
  checklistsAdminQuestionsCreate,
  checklistsAdminQuestionsList,
  checklistsAdminQuestionsPartialUpdate,
} from 'waldur-js-client';

import { QuestionEditor, QuestionFormDialog } from './QuestionFormDialog';
import { questionInitialValues } from './questionInitialValues';

// A call's form: only those apply "Required only when…" to their answers.
const checklist = {
  uuid: 'checklist-uuid',
  url: '/checklists/1/',
  checklist_type: 'proposal_compliance' as const,
};
const FUNDED = 'f0000000000000000000000000000000';
const GROUP = 'a0000000000000000000000000000000';
const ROLE = 'b0000000000000000000000000000000';

const stored = (uuid: string, description: string, extra = {}) => ({
  uuid,
  url: `/questions/${uuid}/`,
  description,
  question_type: 'boolean',
  parent: null,
  question_options: [],
  ...extra,
});

const typeQuestion = async (
  user: ReturnType<typeof userEvent.setup>,
  text: string,
  type: string,
) => {
  await user.type(
    await screen.findByPlaceholderText('Type your question here...'),
    text,
  );
  await openAndSelectOption(user, 'Question type', type);
};

const createdBody = async () => {
  await waitFor(() =>
    expect(checklistsAdminQuestionsCreate).toHaveBeenCalled(),
  );
  return vi.mocked(checklistsAdminQuestionsCreate).mock.calls[0][0].body;
};

describe('the rules of a question in the editor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue({
      data: [
        stored(FUNDED, 'Funded?'),
        stored(GROUP, 'Team', { question_type: 'repeating_group' }),
        stored(ROLE, 'Role', { question_type: 'text_input', parent: GROUP }),
      ],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
      data: [],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionsCreate).mockImplementation(
      ({ body }) =>
        Promise.resolve({
          data: { ...body, uuid: 'new', url: '/questions/new/' },
        }) as any,
    );
    vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
      ({ body }) => Promise.resolve({ data: { ...body, uuid: 'q1' } }) as any,
    );
  });

  it('sends the length limits of a text question', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);
    await typeQuestion(user, 'Abstract', 'Text area');
    await user.type(screen.getByLabelText('Minimum length'), '50');
    await user.type(screen.getByLabelText('Maximum length'), '500');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await createdBody()).toMatchObject({
      min_length: 50,
      max_length: 500,
      integer_only: false,
    });
  });

  it('refuses a minimum length above the maximum', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);
    await typeQuestion(user, 'Abstract', 'Text input');
    await user.type(screen.getByLabelText('Minimum length'), '20');
    await user.type(screen.getByLabelText('Maximum length'), '10');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(
      await screen.findByText(
        'Maximum length cannot be less than the minimum length.',
      ),
    ).toBeInTheDocument();
    expect(checklistsAdminQuestionsCreate).not.toHaveBeenCalled();
  });

  it('refuses a length that is not a whole number of at least 1', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);
    await typeQuestion(user, 'Abstract', 'Text input');
    await user.type(screen.getByLabelText('Minimum length'), '2.5');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(
      await screen.findByText('Enter a whole number of at least 1.'),
    ).toBeInTheDocument();
    expect(checklistsAdminQuestionsCreate).not.toHaveBeenCalled();
  });

  it('sends whole numbers only on a number question', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);
    await typeQuestion(user, 'Nodes', 'Number');
    expect(screen.queryByLabelText('Minimum length')).toBeNull();
    await user.click(screen.getByLabelText('Whole numbers only'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await createdBody()).toMatchObject({
      integer_only: true,
      min_length: null,
      max_length: null,
    });
  });

  it('offers a conditional rule only on a call form', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{
          checklist: { ...checklist, checklist_type: 'project_metadata' },
        }}
      />,
    );
    await typeQuestion(user, 'Funding source', 'Text input');
    expect(
      screen.queryByLabelText('Required only when…'),
    ).not.toBeInTheDocument();
  });

  it('sends the answer that makes a question required', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);
    await typeQuestion(user, 'Funding source', 'Text input');
    await user.click(screen.getByLabelText('Required only when…'));
    await openAndSelectOption(user, 'Depends on question', 'Funded?');
    await openAndSelectOption(user, 'Condition', 'Exact match');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await createdBody()).toMatchObject({
      required: false,
      required_when_question: FUNDED,
      required_when_operator: 'equals',
      required_when_value: false,
    });
  });

  it('offers a question of the same group as of the same row', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{ checklist, question: { uuid: 'q1' } as any }}
        initialValues={{
          description: 'Other role',
          question_type: 'text_input',
          parent: GROUP,
          dependency_logic_operator: 'and',
        }}
      />,
    );
    await user.click(
      await screen.findByLabelText('Required only in rows where…'),
    );
    await user.click(screen.getByLabelText(/Depends on question/));

    const options = (await screen.findAllByRole('option')).map(
      (option) => option.textContent,
    );
    expect(options).toEqual(['Funded?', 'Role (same row)']);
  });

  it('opens a question with its stored rules and clears them with the switch', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{ checklist, question: { uuid: 'q1' } as any }}
        initialValues={questionInitialValues({
          ...stored('q1', 'Funding source'),
          question_type: 'text_input',
          required: false,
          required_when_question: FUNDED,
          required_when_operator: 'not_empty',
          required_when_value: [],
          min_length: 5,
          max_length: 80,
          dependency_logic_operator: 'and',
        } as any)}
      />,
    );

    expect(await screen.findByLabelText('Minimum length')).toHaveValue(5);
    expect(screen.getByLabelText('Maximum length')).toHaveValue(80);
    expect(screen.getByLabelText('Required only when…')).toBeChecked();
    expect(await screen.findByText('Funded?')).toBeInTheDocument();
    expect(screen.getByText('Has any answer')).toBeInTheDocument();

    await user.click(screen.getByLabelText('Required only when…'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'q1' },
        body: {
          required_when_question: null,
          required_when_operator: '',
        },
      }),
    );
  });

  it('on an answered form, lets the condition only be removed', async () => {
    renderWithProviders(
      <QuestionEditor
        checklist={checklist}
        question={{ uuid: 'q1' } as any}
        onDone={() => undefined}
        answeredLock={{ answers: true, conditions: true, required: true }}
        initialValues={questionInitialValues({
          ...stored('q1', 'Funding source'),
          question_type: 'text_input',
          required: false,
          required_when_question: FUNDED,
          required_when_operator: 'not_empty',
          required_when_value: [],
          dependency_logic_operator: 'and',
        } as any)}
      />,
    );

    expect(
      await screen.findByText(
        'People have answered this form, so the condition can only be removed.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Required only when…')).toBeEnabled();
    expect(screen.getByLabelText('Is required?')).toBeDisabled();
    expect(screen.getByLabelText('Depends on question')).toBeDisabled();
  });
});
