import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { getSelectByLabel, openAndSelectOption } from '@/test/select';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checklistsAdminQuestionDependenciesDestroy,
  checklistsAdminQuestionDependenciesList,
  checklistsAdminQuestionOptionsCreate,
  checklistsAdminQuestionsCreate,
  checklistsAdminQuestionsList,
  checklistsAdminQuestionsPartialUpdate,
} from 'waldur-js-client';

import { QuestionEditor, QuestionFormDialog } from './QuestionFormDialog';

const findSelectByLabel = (label: string) =>
  waitFor(() => getSelectByLabel(label));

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

  it('offers a sum only on the forms of a call', async () => {
    for (const [checklist_type, offered] of [
      ['workflow_step', true],
      ['project_metadata', false],
      ['onboarding_customer', false],
    ] as const) {
      const user = userEvent.setup();
      const { unmount } = renderWithProviders(
        <QuestionFormDialog
          resolve={{ checklist: { ...checklist, checklist_type } }}
        />,
      );
      await screen.findByPlaceholderText('Type your question here...');
      await openAndSelectOption(user, 'Question type', 'Number');
      if (offered) {
        expect(await findSelectByLabel('Sum of')).toBeTruthy();
      } else {
        expect(screen.queryByLabelText('Sum of')).toBeNull();
      }
      unmount();
    }
  });

  it("hides an evaluation form question's answers from the applicant", async () => {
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
      'Note to the call team',
    );
    await openAndSelectOption(user, 'Question type', 'Text input');
    await user.click(screen.getByLabelText('Hide answers from the applicant'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsCreate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsCreate).mock.calls[0][0];
    expect(body).toMatchObject({ hidden_from_applicant: true });
  });

  it('clears the setting when the question becomes a title', async () => {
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
          checklist: { ...checklist, checklist_type: 'workflow_step' },
          question: { uuid: 'q1' } as any,
        }}
        initialValues={{
          description: 'Note',
          question_type: 'text_input',
          dependency_logic_operator: 'and',
          hidden_from_applicant: true,
        }}
      />,
    );

    await screen.findByPlaceholderText('Type your question here...');
    await openAndSelectOption(user, 'Question type', 'Title');
    expect(
      screen.queryByLabelText('Hide answers from the applicant'),
    ).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
      .calls[0][0];
    expect(body).toMatchObject({ hidden_from_applicant: false });
  });

  it('offers the setting only in a workflow step form', async () => {
    for (const checklist_type of [
      'proposal_compliance',
      'resource_request',
    ] as const) {
      const user = userEvent.setup();
      const { unmount } = renderWithProviders(
        <QuestionFormDialog
          resolve={{ checklist: { ...checklist, checklist_type } }}
        />,
      );
      await screen.findByPlaceholderText('Type your question here...');
      await openAndSelectOption(user, 'Question type', 'Text input');
      expect(
        screen.queryByLabelText('Hide answers from the applicant'),
      ).toBeNull();
      unmount();
    }
  });

  describe('with answers hidden from the applicant', () => {
    const stepForm = { ...checklist, checklist_type: 'workflow_step' as const };
    const formQuestion = (uuid: string, extra: object = {}) => ({
      uuid,
      url: `/questions/${uuid}/`,
      description: `Question ${uuid}`,
      question_type: 'text_input',
      ...extra,
    });

    beforeEach(() => {
      vi.mocked(checklistsAdminQuestionsList).mockResolvedValue({
        data: [
          formQuestion('note', { hidden_from_applicant: true }),
          formQuestion('notes', {
            question_type: 'section',
            hidden_from_applicant: true,
          }),
          formQuestion('in-notes', { section: 'notes' }),
          formQuestion('shown'),
        ],
        response: { headers: new Headers() },
      } as any);
      vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
        ({ body }) =>
          Promise.resolve({
            data: { ...body, uuid: 'q1', url: '/q1/' },
          }) as any,
      );
      vi.mocked(checklistsAdminQuestionDependenciesDestroy).mockResolvedValue(
        {} as any,
      );
    });

    const editQuestion = (extra: object = {}, form: object = stepForm) =>
      renderWithProviders(
        <QuestionFormDialog
          resolve={{ checklist: form, question: { uuid: 'q1' } as any }}
          initialValues={{
            description: 'Score',
            question_type: 'text_input',
            dependency_logic_operator: 'and',
            ...extra,
          }}
        />,
      );

    const conditionCandidates = async (
      user: ReturnType<typeof userEvent.setup>,
    ) => {
      await user.click(screen.getByRole('tab', { name: 'Visibility' }));
      await user.click(
        await screen.findByRole('button', { name: /Add condition/i }),
      );
      await user.click(screen.getByLabelText(/Depends on question/i));
      return ['note', 'in-notes', 'shown'].filter((uuid) =>
        screen.queryByText(`Question ${uuid}`),
      );
    };

    it("leaves them out of a shown question's conditions", async () => {
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
        data: [],
        response: { headers: new Headers() },
      } as any);
      const user = userEvent.setup();
      editQuestion();
      await screen.findByPlaceholderText('Type your question here...');
      expect(await conditionCandidates(user)).toEqual(['shown']);
    });

    it("offers them to a hidden question's conditions", async () => {
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
        data: [],
        response: { headers: new Headers() },
      } as any);
      const user = userEvent.setup();
      editQuestion({ hidden_from_applicant: true });
      await screen.findByPlaceholderText('Type your question here...');
      expect(await conditionCandidates(user)).toEqual([
        'note',
        'in-notes',
        'shown',
      ]);
    });

    it('removes a condition before showing the question that had it', async () => {
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
        data: [
          {
            uuid: 'dep-1',
            depends_on_question: '/questions/note/',
            operator: 'not_empty',
            required_answer_value: null,
          },
        ],
        response: { headers: new Headers() },
      } as any);
      vi.mocked(checklistsAdminQuestionsPartialUpdate).mockRejectedValueOnce(
        new Error('Refused'),
      );
      const user = userEvent.setup();
      editQuestion({ hidden_from_applicant: true });
      await screen.findByPlaceholderText('Type your question here...');
      await user.click(
        screen.getByLabelText('Hide answers from the applicant'),
      );
      await user.click(screen.getByRole('tab', { name: 'Visibility' }));
      await screen.findByText('Condition 1');
      await user.click(screen.getByRole('button', { name: 'Remove' }));

      // The first try fails: the retry does not remove the condition again.
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalledTimes(1),
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(useModal().closeDialog).toHaveBeenCalled());

      expect(checklistsAdminQuestionDependenciesDestroy).toHaveBeenCalledTimes(
        1,
      );
      expect(checklistsAdminQuestionDependenciesDestroy).toHaveBeenCalledWith({
        path: { uuid: 'dep-1' },
      });
      expect(
        vi.mocked(checklistsAdminQuestionDependenciesDestroy).mock
          .invocationCallOrder[0],
      ).toBeLessThan(
        vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
          .invocationCallOrder[0],
      );
      const { body } = vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
        .calls[1][0];
      expect(body).toMatchObject({ hidden_from_applicant: false });
    });

    it('says when its section already hides its answers', async () => {
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
        data: [],
        response: { headers: new Headers() },
      } as any);
      editQuestion({ section: 'notes' });
      expect(
        await screen.findByText(
          'Its answers are already hidden from the applicant with its section.',
        ),
      ).toBeInTheDocument();
    });

    it("leaves the setting as stored when the form's type is unknown", async () => {
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
        data: [],
        response: { headers: new Headers() },
      } as any);
      const user = userEvent.setup();
      editQuestion({ hidden_from_applicant: true }, checklist);
      await user.type(
        await screen.findByPlaceholderText('Type your question here...'),
        ' out of 10',
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalledWith({
          path: { uuid: 'q1' },
          body: { description: 'Score out of 10' },
        }),
      );
    });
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

  it("sets the conditions of a group's question from the top level and its own row", async () => {
    const GROUP = '0123456789abcdef0123456789abcdef';
    const OTHER_GROUP = 'fedcba9876543210fedcba9876543210';
    const SPECIFY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const question = (uuid, description, extra = {}) => ({
      uuid,
      url: `/questions/${uuid}/`,
      description,
      question_type: 'single_select',
      parent: null,
      ...extra,
    });
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue({
      data: [
        question('c0000000000000000000000000000000', 'Country'),
        question(GROUP, 'Team', { question_type: 'repeating_group' }),
        question('b0000000000000000000000000000000', 'Organisation type', {
          parent: GROUP,
        }),
        question(SPECIFY, 'Other: specify', {
          question_type: 'text_input',
          parent: GROUP,
        }),
        question(OTHER_GROUP, 'Partitions', {
          question_type: 'repeating_group',
        }),
        question('d0000000000000000000000000000000', 'Partition', {
          parent: OTHER_GROUP,
        }),
      ],
      response: { headers: new Headers() },
    } as any);
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
      data: [],
      response: { headers: new Headers() },
    } as any);
    const user = userEvent.setup();
    renderWithProviders(
      <QuestionFormDialog
        resolve={{ checklist, question: { uuid: SPECIFY } as any }}
        initialValues={{
          description: 'Other: specify',
          question_type: 'text_input',
          parent: GROUP,
          dependency_logic_operator: 'and',
        }}
      />,
    );

    await user.click(await screen.findByRole('tab', { name: 'Visibility' }));
    await user.click(
      await screen.findByRole('button', { name: /Add condition/i }),
    );
    await user.click(screen.getByLabelText(/Depends on question/i));

    const options = (await screen.findAllByRole('option')).map(
      (option) => option.textContent,
    );
    expect(options).toEqual([
      'Country',
      'Partitions',
      'Organisation type (same row)',
    ]);
  });

  describe("a group's question with a same-row condition", () => {
    const GROUP = '0123456789abcdef0123456789abcdef';
    const KIND = 'b0000000000000000000000000000000';
    const SPECIFY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const question = (uuid, description, extra = {}) => ({
      uuid,
      url: `/questions/${uuid}/`,
      description,
      question_type: 'single_select',
      parent: null,
      ...extra,
    });

    beforeEach(() => {
      vi.mocked(checklistsAdminQuestionsList).mockResolvedValue({
        data: [
          question('c0000000000000000000000000000000', 'Country'),
          question(GROUP, 'Team', { question_type: 'repeating_group' }),
          question(KIND, 'Organisation type', { parent: GROUP }),
          question(SPECIFY, 'Other: specify', {
            question_type: 'text_input',
            parent: GROUP,
          }),
        ],
        response: { headers: new Headers() },
      } as any);
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue({
        data: [
          {
            uuid: 'dep-1',
            depends_on_question: `/questions/${KIND}/`,
            operator: 'not_empty',
            required_answer_value: null,
          },
        ],
        response: { headers: new Headers() },
      } as any);
      vi.mocked(checklistsAdminQuestionDependenciesDestroy).mockResolvedValue(
        {} as any,
      );
      vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
        ({ body }) =>
          Promise.resolve({ data: { ...body, uuid: SPECIFY } }) as any,
      );
    });

    const renderEditor = () =>
      renderWithProviders(
        <QuestionFormDialog
          resolve={{ checklist, question: { uuid: SPECIFY } as any }}
          initialValues={{
            description: 'Other: specify',
            question_type: 'text_input',
            parent: GROUP,
            dependency_logic_operator: 'and',
          }}
        />,
      );

    it('deletes a removed condition before saving the question', async () => {
      const user = userEvent.setup();
      renderEditor();

      await user.click(await screen.findByRole('tab', { name: 'Visibility' }));
      await screen.findByText('Condition 1');
      await user.click(screen.getByRole('button', { name: 'Remove' }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      await waitFor(() =>
        expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalled(),
      );
      expect(checklistsAdminQuestionDependenciesDestroy).toHaveBeenCalledTimes(
        1,
      );
      expect(checklistsAdminQuestionDependenciesDestroy).toHaveBeenCalledWith({
        path: { uuid: 'dep-1' },
      });
      expect(
        vi.mocked(checklistsAdminQuestionDependenciesDestroy).mock
          .invocationCallOrder[0],
      ).toBeLessThan(
        vi.mocked(checklistsAdminQuestionsPartialUpdate).mock
          .invocationCallOrder[0],
      );
    });

    it('flags a condition the question can no longer name, and keeps it from saving', async () => {
      const user = userEvent.setup();
      renderEditor();

      await screen.findByPlaceholderText('Type your question here...');
      // Moved out of its group: there is no row to share any more.
      const group = within(await findSelectByLabel('Repeating group'));
      await user.click(group.getByRole('combobox'));
      await user.keyboard('{Backspace}{Escape}');
      await user.click(await screen.findByRole('tab', { name: 'Visibility' }));

      expect(
        await screen.findByText(
          /names a question that this question cannot depend on where it is now/,
        ),
      ).toHaveAttribute('role', 'alert');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(checklistsAdminQuestionsPartialUpdate).not.toHaveBeenCalled();
      expect(checklistsAdminQuestionDependenciesDestroy).not.toHaveBeenCalled();
    });
  });

  describe('with earlier forms', () => {
    const asked = (uuid: string, extra: object = {}) => ({
      uuid,
      url: `/questions/${uuid}/`,
      description: `Question ${uuid}`,
      question_type: 'boolean',
      ...extra,
    });
    const FORMS: Record<string, object[]> = {
      'checklist-uuid': [asked('own')],
      application: [asked('gpu')],
      report: [
        asked('score'),
        asked('secret', { hidden_from_applicant: true }),
        asked('text', { question_type: 'text_input' }),
        asked('cell', { parent: 'table' }),
      ],
    };
    const earlierForms = [
      {
        uuid: 'application',
        name: 'Application form',
        conditions: true,
        prefills: false,
      },
      { uuid: 'report', name: 'Report', conditions: true, prefills: true },
    ];
    const page = (data: object[]) =>
      ({ data, response: { headers: new Headers() } }) as any;

    beforeEach(() => {
      vi.mocked(checklistsAdminQuestionsList).mockImplementation(((options) =>
        Promise.resolve(
          page(FORMS[options.query.checklist_uuid] ?? []),
        )) as any);
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue(
        page([]),
      );
      vi.mocked(checklistsAdminQuestionsPartialUpdate).mockImplementation(
        ({ body }) =>
          Promise.resolve({
            data: { ...body, uuid: 'q1', url: '/q1/' },
          }) as any,
      );
    });

    const renderEditor = (values: object = {}, forms = earlierForms) =>
      renderWithProviders(
        <QuestionEditor
          checklist={{ ...checklist, checklist_type: 'workflow_step' } as any}
          question={{ uuid: 'q1' } as any}
          initialValues={
            {
              description: 'Final score',
              question_type: 'boolean',
              dependency_logic_operator: 'and',
              ...values,
            } as any
          }
          onDone={vi.fn()}
          onCancel={vi.fn()}
          earlierForms={forms}
        />,
      );
    const save = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByRole('button', { name: /Save|Confirm/ }));
      await waitFor(() =>
        expect(checklistsAdminQuestionsPartialUpdate).toHaveBeenCalled(),
      );
      return vi.mocked(checklistsAdminQuestionsPartialUpdate).mock.calls[0][0]
        .body as any;
    };

    it('offers their questions to a condition, named with the form', async () => {
      const user = userEvent.setup();
      renderEditor();
      await user.click(await screen.findByRole('tab', { name: 'Visibility' }));
      await user.click(
        await screen.findByRole('button', { name: /Add condition/i }),
      );
      await user.click(screen.getByLabelText(/Depends on question/i));
      expect(
        screen.getAllByRole('option').map((option) => option.textContent),
      ).toEqual([
        'Question own',
        'Question gpu (Application form)',
        'Question score (Report)',
        'Question text (Report)',
      ]);
    });

    it('starts the question from an answer of a fitting type', async () => {
      const user = userEvent.setup();
      renderEditor();
      const field = within(
        await findSelectByLabel('Fill in from an earlier step'),
      );
      await user.click(field.getByRole('combobox'));
      expect(
        screen.getAllByRole('option').map((option) => option.textContent),
      ).toEqual(['Question score (Report)']);
      await user.click(screen.getByRole('option'));
      expect((await save(user)).prefill_from).toBe('score');
    });

    it('clears the source once the profile fills in the question', async () => {
      const user = userEvent.setup();
      renderEditor({
        question_type: 'text_input',
        prefill_from: 'text',
        autofill_source: 'full_name',
      });
      await user.type(
        await screen.findByPlaceholderText('Type your question here...'),
        '!',
      );
      expect((await save(user)).prefill_from).toBeNull();
    });

    it('offers the profile once a change of type rules out the step', async () => {
      renderEditor({ question_type: 'phone_number', prefill_from: 'text' });
      expect(
        await screen.findByText('Fill in from profile'),
      ).toBeInTheDocument();
      expect(screen.queryByText('Fill in from an earlier step')).toBeNull();
    });

    it('offers the step once a change of type rules out the profile', async () => {
      renderEditor({ autofill_source: 'full_name' });
      expect(
        await screen.findByText('Fill in from an earlier step'),
      ).toBeInTheDocument();
      expect(screen.queryByText('Fill in from profile')).toBeNull();
    });

    it('is not offered without such forms', async () => {
      renderEditor({}, []);
      await screen.findByPlaceholderText('Type your question here...');
      expect(screen.queryByText('Fill in from an earlier step')).toBeNull();
    });

    it('keeps a condition on a form not listed, which can only be removed', async () => {
      vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue(
        page([
          {
            uuid: 'dep-1',
            depends_on_question: '/questions/unlisted/',
            depends_on_question_name: 'Should they benchmark?',
            operator: 'equals',
            required_answer_value: true,
          },
        ]),
      );
      const user = userEvent.setup();
      renderEditor({}, []);
      await user.click(await screen.findByRole('tab', { name: 'Visibility' }));
      expect(
        await screen.findByText(/Should they benchmark\?.*another form/),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText(/Depends on question/i)).toBeNull();
      // It takes the place of none of this form's own questions.
      expect(
        screen.getByRole('button', { name: /Add condition/i }),
      ).toBeEnabled();
      await user.click(screen.getByRole('tab', { name: 'General' }));
      await user.type(
        screen.getByPlaceholderText('Type your question here...'),
        '!',
      );
      await save(user);
      expect(checklistsAdminQuestionDependenciesDestroy).not.toHaveBeenCalled();
    });
  });
});
