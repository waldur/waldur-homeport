import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { openAndSelectOption } from '@/test/select';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checklistsAdminQuestionDependenciesList,
  checklistsAdminQuestionOptionsCreate,
  checklistsAdminQuestionsCreate,
  checklistsAdminQuestionsList,
  checklistsAdminQuestionsPartialUpdate,
} from 'waldur-js-client';

import { QuestionFormDialog } from './QuestionFormDialog';

const checklist = { uuid: 'checklist-uuid', url: '/checklists/1/' };

const addQuestion = async (
  user: ReturnType<typeof userEvent.setup>,
  text: string,
) => {
  await user.type(
    await screen.findByPlaceholderText('Type your question here...'),
    text,
  );
  await openAndSelectOption(user, 'Question type', 'Boolean');
  await user.click(screen.getByRole('button', { name: 'Confirm' }));
};

describe('QuestionFormDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(checklistsAdminQuestionsCreate).mockImplementation(
      ({ body }) =>
        Promise.resolve({
          data: { ...body, uuid: body.description, url: body.description },
        }) as any,
    );
  });

  it('saves the question and closes the dialog', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);

    await addQuestion(user, 'First');

    await waitFor(() => expect(useModal().closeDialog).toHaveBeenCalled());
    expect(checklistsAdminQuestionsCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({
        checklist: checklist.url,
        description: 'First',
        question_type: 'boolean',
      }),
    });
  });

  it('creates a second question after "Create another"', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);

    await user.click(await screen.findByLabelText('Create another'));
    await addQuestion(user, 'First');
    await waitFor(() =>
      expect(checklistsAdminQuestionsCreate).toHaveBeenCalledTimes(1),
    );
    await addQuestion(user, 'Second');

    await waitFor(() => expect(useModal().closeDialog).toHaveBeenCalled());
    expect(checklistsAdminQuestionsCreate).toHaveBeenCalledTimes(2);
    expect(checklistsAdminQuestionsCreate).toHaveBeenLastCalledWith({
      body: expect.objectContaining({ description: 'Second' }),
    });
  });

  it('sends the range of a year question', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);

    await user.type(
      await screen.findByPlaceholderText('Type your question here...'),
      'Since when?',
    );
    await openAndSelectOption(user, 'Question type', 'Year');
    await user.type(screen.getByLabelText('Min value'), '2000');
    await user.type(screen.getByLabelText('Max value'), '2030');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsCreate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsCreate).mock.calls[0][0];
    expect(String(body.min_value)).toBe('2000');
    expect(String(body.max_value)).toBe('2030');
  });

  it('clears review and guidance settings when a question becomes a title', async () => {
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
      data: [],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
      ({ body }) => Promise.resolve({ data: { ...body, uuid: 'q1' } }) as any,
    );
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{
          checklist: { ...checklist, checklist_type: 'proposal_compliance' },
          question: { uuid: 'q1' } as any,
        }}
        initialValues={{
          description: 'Application',
          question_type: 'boolean',
          required: true,
          review_answer_value: 'yes',
          dependency_logic_operator: 'and',
          // Kept from when it was a group.
          unique_columns: ['0123456789abcdef0123456789abcdef'],
        }}
      />,
    );

    await screen.findByPlaceholderText('Type your question here...');
    await openAndSelectOption(user, 'Question type', 'Title');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
      .calls[0][0];
    expect(body).toMatchObject({
      question_type: 'title',
      required: false,
      review_answer_value: [],
      operator: '',
      always_requires_review: false,
      guidance_operator: '',
      guidance_answer_value: null,
      always_show_guidance: true,
    });
    // Only a repeating group holds rules across rows: one kept from when it
    // was one is cleared.
    expect(body).toMatchObject({ unique_columns: [] });
    expect(body).not.toHaveProperty('column_totals');
  });

  it("sends a call form question's export alias and profile field", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{
          checklist: { ...checklist, checklist_type: 'proposal_compliance' },
        }}
      />,
    );

    await user.type(
      await screen.findByPlaceholderText('Type your question here...'),
      'Principal investigator',
    );
    await openAndSelectOption(user, 'Question type', 'Text input');
    await user.type(screen.getByLabelText('Export alias'), 'pi_name');
    await openAndSelectOption(user, 'Fill in from profile', 'Full name');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsCreate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsCreate).mock.calls[0][0];
    expect(body).toMatchObject({
      export_alias: 'pi_name',
      autofill_source: 'full_name',
    });
  });

  it('refuses an export alias that is not a slug', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{
          checklist: { ...checklist, checklist_type: 'workflow_step' },
        }}
      />,
    );

    await user.type(
      await screen.findByPlaceholderText('Type your question here...'),
      'Score',
    );
    await openAndSelectOption(user, 'Question type', 'Text input');
    await user.type(screen.getByLabelText('Export alias'), 'PI name');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(
      await screen.findByText(
        'Use only letters, digits, hyphens and underscores.',
      ),
    ).toBeInTheDocument();
    expect(checklistsAdminQuestionsCreate).not.toHaveBeenCalled();
  });

  it('clears the profile field when the question stops taking text', async () => {
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
      data: [],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
      ({ body }) => Promise.resolve({ data: { ...body, uuid: 'q1' } }) as any,
    );
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{
          checklist: { ...checklist, checklist_type: 'proposal_compliance' },
          question: { uuid: 'q1' } as any,
        }}
        initialValues={{
          description: 'Age',
          question_type: 'text_input',
          dependency_logic_operator: 'and',
          export_alias: 'age',
          autofill_source: 'job_title',
        }}
      />,
    );

    await screen.findByPlaceholderText('Type your question here...');
    await openAndSelectOption(user, 'Question type', 'Number');
    expect(screen.queryByLabelText('Fill in from profile')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
      .calls[0][0];
    expect(body).toMatchObject({ autofill_source: '' });
    // The alias holds for any question with an answer of its own.
    expect(body).not.toHaveProperty('export_alias');
  });

  it('offers neither outside the forms of a call', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);

    await screen.findByPlaceholderText('Type your question here...');
    await openAndSelectOption(user, 'Question type', 'Text input');

    expect(screen.queryByLabelText('Export alias')).toBeNull();
    expect(screen.queryByLabelText('Fill in from profile')).toBeNull();
  });

  it('sends only what was changed, so a move made meanwhile stays', async () => {
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
      data: [],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
      ({ body }) => Promise.resolve({ data: { ...body, uuid: 'q1' } }) as any,
    );
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{ checklist, question: { uuid: 'q1' } as any }}
        initialValues={{
          description: 'Budget',
          question_type: 'number',
          required: true,
          order: 3,
          section: 'details',
          dependency_logic_operator: 'and',
        }}
      />,
    );

    await user.type(
      await screen.findByPlaceholderText('Type your question here...'),
      ' in euros',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'q1' },
        body: { description: 'Budget in euros' },
      }),
    );
  });

  it("sends a group's rules across rows, leaving out stale ones", async () => {
    const GROUP = '0123456789abcdef0123456789abcdef';
    const SHARE = 'f0e1d2c3b4a5968778695a4b3c2d1e0f';
    const TECH = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const GONE = '11111111222233334444555555555555';
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue({
      data: [
        {
          uuid: SHARE,
          description: 'Share',
          question_type: 'number',
          parent: GROUP,
          min_value: '0',
        },
        {
          uuid: 'b0000000000000000000000000000000',
          description: 'Delta',
          question_type: 'number',
          parent: GROUP,
          min_value: null,
        },
        {
          uuid: TECH,
          description: 'Technology',
          question_type: 'single_select',
          parent: GROUP,
        },
      ],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
      data: [],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
      ({ body }) => Promise.resolve({ data: { ...body, uuid: GROUP } }) as any,
    );
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{
          checklist,
          question: { uuid: GROUP } as any,
        }}
        initialValues={{
          description: 'Technologies',
          question_type: 'repeating_group',
          dependency_logic_operator: 'and',
          column_totals: [{ question: SHARE, max: 100, exact: true }],
          unique_columns: [TECH, GONE],
        }}
      />,
    );

    expect(await screen.findByText('Column totals')).toBeInTheDocument();
    await user.type(
      screen.getByPlaceholderText('Type your question here...'),
      ' used',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
      .calls[0][0];
    // Unchanged, so left as stored; the rule naming a column the group lost
    // is cleared.
    expect(body).not.toHaveProperty('column_totals');
    expect(body.unique_columns).toEqual([TECH]);
  });

  it('says a new group sets its rules once it has questions', async () => {
    const user = userEvent.setup();
    renderWithProviders(<QuestionFormDialog resolve={{ checklist }} />);
    await user.type(
      await screen.findByPlaceholderText('Type your question here...'),
      'Technologies',
    );
    await openAndSelectOption(user, 'Question type', 'Repeating group');
    expect(
      screen.getByText(/add questions to the group, then edit the group/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(checklistsAdminQuestionsCreate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsCreate).mock.calls[0][0];
    expect(body).toMatchObject({ column_totals: [], unique_columns: [] });
  });

  it('keeps the stored minimum until new options allow a higher one', async () => {
    const options = ['A', 'B', 'C'].map((label, order) => ({
      uuid: `option-${order}`,
      label,
      order,
    }));
    const question = {
      uuid: 'question-uuid',
      url: '/questions/1/',
      description: 'Pick',
      question_type: 'multi_select',
      required: true,
      min_selections: 2,
      question_options: options,
    } as any;
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(checklistsAdminQuestionOptionsCreate).mockResolvedValue({
      data: {},
    } as any);
    vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
      ({ body }) => Promise.resolve({ data: { ...question, ...body } }) as any,
    );
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{ checklist, question }}
        initialValues={
          {
            description: 'Pick',
            question_type: 'multi_select',
            required: true,
            options: ['A', 'B', 'C', 'D'],
            min_selections: '4',
          } as any
        }
      />,
    );

    // Saving is offered once something changed.
    await user.type(
      await screen.findByPlaceholderText('Type your question here...'),
      '?',
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'question-uuid' },
        body: { min_selections: 4 },
      }),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
      .calls[0][0];
    expect(body).not.toHaveProperty('min_selections');
    expect(checklistsAdminQuestionOptionsCreate).toHaveBeenCalledTimes(1);
  });
});
