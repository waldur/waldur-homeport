import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';

import { QuestionForm } from './QuestionForm';
import { ChecklistQuestionForm } from './types';

const initialValues = {
  question_type: 'section',
  description: 'Project',
} as ChecklistQuestionForm;

/** A page that keeps the form's values, as the Call designer does. */
const Page = () => {
  const [values, setValues] = useState<ChecklistQuestionForm>();
  return (
    <>
      <output>{values?.description}</output>
      <QuestionForm
        title="Edit section"
        layout="panel"
        isEdit
        local
        initialValues={initialValues}
        onSubmit={() => Promise.resolve(true)}
        onDone={() => undefined}
        onValuesChange={(next) => setValues(next)}
      />
    </>
  );
};

// React logs the warning once per file, so a second test here could not fail.
it('tells the page its values as they are edited, never while rendering', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  renderWithProviders(<Page />);
  expect(screen.getByRole('status').textContent).toBe('Project');

  await userEvent.type(screen.getByDisplayValue('Project'), ' plan');
  expect(screen.getByRole('status').textContent).toBe('Project plan');

  const messages = logged.mock.calls.map(([message]) => String(message));
  logged.mockRestore();
  expect(
    messages.filter((message) => /Cannot update a component/.test(message)),
  ).toEqual([]);
});
