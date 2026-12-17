import { act, render, screen, waitFor } from '@testing-library/react';
import { FormApi } from 'final-form';
import { Field, Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { getCharacterLimitError } from './questionTypes';
import { RichTextAnswer } from './RichTextAnswer';

const QUESTION = { question_type: 'rich_text', rich_text_char_limit: 10 };

// The editor is the shared test mock (test/mocks/markdown.tsx), which shows
// the `invalid` it is given as aria-invalid.
const renderAnswer = (
  validate: (value: string) => string | undefined,
  initial = '',
) => {
  let api: FormApi;
  render(
    <Form
      onSubmit={vi.fn()}
      initialValues={{ answer: initial }}
      render={({ form }) => {
        api = form;
        return (
          <Field name="answer" component={RichTextAnswer} validate={validate} />
        );
      }}
    />,
  );
  const invalid = () =>
    screen.getByTestId('markdown-editor').getAttribute('aria-invalid') ===
    'true';
  return { form: () => api, invalid };
};

describe('RichTextAnswer', () => {
  it('marks the text invalid once it runs over its limit', async () => {
    const { form, invalid } = renderAnswer((value) =>
      getCharacterLimitError(QUESTION, value),
    );
    await waitFor(() => expect(invalid()).toBe(false));

    act(() => form().change('answer', 'eleven char'));

    await waitFor(() => expect(invalid()).toBe(true));

    act(() => form().change('answer', 'ten chars!'));

    await waitFor(() => expect(invalid()).toBe(false));
  });

  it('does not flag an empty required answer before anyone has been at it', async () => {
    const { form, invalid } = renderAnswer((value) =>
      value ? undefined : 'This field is required.',
    );
    await waitFor(() => expect(invalid()).toBe(false));

    act(() => {
      form().submit();
    });

    await waitFor(() => expect(invalid()).toBe(true));
  });
});
