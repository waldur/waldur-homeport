import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, FormSpy } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { QuestionAnswerField } from './QuestionAnswerField';

const renderRichText = (limit: number | null, value = '') =>
  render(
    <Form
      onSubmit={vi.fn()}
      initialValues={{ answer: value }}
      render={() => (
        <>
          <QuestionAnswerField
            name="answer"
            label="Summary"
            question={
              {
                uuid: 'q',
                question_type: 'rich_text',
                rich_text_char_limit: limit,
              } as any
            }
          />
          {/* The form around the field shows its error (AnswerError). */}
          <FormSpy subscription={{ errors: true }}>
            {({ errors }) => <output>{errors.answer}</output>}
          </FormSpy>
        </>
      )}
    />,
  );

describe('a rich text answer with a character limit', () => {
  it('counts the characters against the limit while typing', async () => {
    renderRichText(10, 'abc');
    expect(screen.getByText('3 / 10 characters')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox'), 'de');

    expect(screen.getByText('5 / 10 characters')).toBeInTheDocument();
  });

  it('marks an answer over the limit', async () => {
    renderRichText(3);
    const box = screen.getByRole('textbox');

    await userEvent.type(box, 'abc');
    expect(screen.getByRole('status')).toHaveTextContent('');

    await userEvent.type(box, 'd');
    expect(screen.getByText('4 / 3 characters')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'At most 3 characters.',
    );
  });

  it('shows no count without a limit', () => {
    renderRichText(null, 'abc');
    expect(screen.queryByText(/characters/)).not.toBeInTheDocument();
  });
});
