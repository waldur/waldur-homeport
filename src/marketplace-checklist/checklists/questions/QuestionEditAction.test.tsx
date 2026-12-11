import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  checklistsAdminQuestionDependenciesList,
  checklistsAdminQuestionsList,
  checklistsAdminQuestionsUpdate,
} from 'waldur-js-client';

import { QuestionFormDialog } from 'waldur-projects/question-editor';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { QuestionEditAction } from './QuestionEditAction';

const row = {
  uuid: 'q1',
  url: '/questions/q1/',
  checklist: '/checklists/1/',
  checklist_uuid: 'checklist-uuid',
  checklist_type: 'proposal_compliance',
  description: 'Abstract',
  question_options: [],
  dependency_logic_operator: 'and',
};

/** Opens the question from its Edit action, changes only its text and returns
 * what saving sent. */
const saveNewText = async (question) => {
  const user = userEvent.setup();
  const { unmount } = renderWithProviders(
    <QuestionEditAction row={question} />,
  );
  await user.click(screen.getByText('Edit'));
  const [, { resolve, initialValues }] = vi.mocked(useModal().openDialog).mock
    .calls[0] as any;
  unmount();

  renderWithProviders(
    <QuestionFormDialog resolve={resolve} initialValues={initialValues} />,
  );
  await user.type(await screen.findByDisplayValue('Abstract'), ' text');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() =>
    expect(checklistsAdminQuestionsUpdate).toHaveBeenCalled(),
  );
  return vi.mocked(checklistsAdminQuestionsUpdate).mock.calls[0][0].body;
};

describe('QuestionEditAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const empty = { data: [], response: { headers: new Headers() } } as any;
    vi.mocked(checklistsAdminQuestionsList).mockResolvedValue(empty);
    vi.mocked(checklistsAdminQuestionDependenciesList).mockResolvedValue(empty);
    vi.mocked(checklistsAdminQuestionsUpdate).mockImplementation(
      ({ body }) => Promise.resolve({ data: { ...body, uuid: 'q1' } }) as any,
    );
  });

  it('keeps the limit and toolbar of a rich text question', async () => {
    const body = await saveNewText({
      ...row,
      question_type: 'rich_text',
      rich_text_char_limit: 2000,
      rich_text_toolbar_level: 'extended',
    });
    expect(body).toMatchObject({
      description: 'Abstract text',
      rich_text_char_limit: 2000,
      rich_text_toolbar_level: 'extended',
    });
  });

  it('keeps the scale of a Likert question', async () => {
    const scale = {
      likert_scale_length: 7,
      likert_low_label: 'Never',
      likert_high_label: 'Always',
      likert_allow_na: true,
    };
    const body = await saveNewText({
      ...row,
      question_type: 'likert',
      ...scale,
    });
    expect(body).toMatchObject(scale);
  });
});
