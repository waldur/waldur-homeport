import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, FormSpy } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { QuestionAnswerField } from './QuestionAnswerField';

const renderField = (question: object, value: unknown = '') =>
  render(
    <Form
      onSubmit={vi.fn()}
      initialValues={{ answer: value }}
      render={() => (
        <>
          <QuestionAnswerField
            name="answer"
            label="Answer"
            question={{ uuid: 'q', ...question } as any}
          />
          <FormSpy subscription={{ errors: true }}>
            {({ errors }) => <output>{errors.answer}</output>}
          </FormSpy>
        </>
      )}
    />,
  );

describe('a text answer with length limits', () => {
  it('counts the characters against the limits while typing', async () => {
    renderField(
      { question_type: 'text_input', min_length: 3, max_length: 10 },
      'ab',
    );
    expect(screen.getByText('2 characters, 3 to 10')).toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox'), 'c');

    expect(screen.getByText('3 characters, 3 to 10')).toBeInTheDocument();
  });

  it('refuses an answer shorter than the minimum, as the server does', async () => {
    renderField({ question_type: 'text_area', min_length: 5 });

    await userEvent.type(screen.getByRole('textbox'), 'abc');

    expect(screen.getByRole('status')).toHaveTextContent(
      'Write at least 5 characters; the answer has 3.',
    );
  });

  it('puts the error in place of the count once the field is left', async () => {
    renderField({ question_type: 'text_area', min_length: 5 });

    await userEvent.type(screen.getByRole('textbox'), 'abc');
    expect(screen.getByText('3 characters, at least 5')).toBeInTheDocument();
    await userEvent.tab();

    expect(screen.queryByText('3 characters, at least 5')).toBeNull();
    await userEvent.type(screen.getByRole('textbox'), 'de');
    expect(screen.getByText('5 characters, at least 5')).toBeInTheDocument();
  });

  it('says one character in the singular', async () => {
    renderField({ question_type: 'text_input', max_length: 1 });

    await userEvent.type(screen.getByRole('textbox'), 'ab');

    expect(screen.getByRole('status')).toHaveTextContent(
      'Write at most one character; the answer has 2.',
    );
  });

  it('holds no blank answer to the minimum', () => {
    renderField({ question_type: 'text_input', min_length: 5 }, '');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('refuses an answer longer than the maximum', async () => {
    renderField({ question_type: 'text_input', max_length: 3 });

    await userEvent.type(screen.getByRole('textbox'), 'abcd');

    expect(screen.getByText('4 / 3 characters')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Write at most 3 characters; the answer has 4.',
    );
  });

  it('counts a character outside the basic plane once', () => {
    renderField({ question_type: 'text_input', max_length: 2 }, '👍👍');
    expect(screen.getByText('2 / 2 characters')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});

describe('a number answer of whole numbers only', () => {
  it('steps by 1 and refuses a decimal', async () => {
    renderField({ question_type: 'number', integer_only: true }, null);
    const box = screen.getByRole('spinbutton');
    expect(box).toHaveAttribute('step', '1');

    await userEvent.type(box, '2.5');

    expect(screen.getByRole('status')).toHaveTextContent(
      'Enter a whole number.',
    );
  });

  it('takes a whole number', async () => {
    renderField({ question_type: 'number', integer_only: true }, null);

    await userEvent.type(screen.getByRole('spinbutton'), '3');

    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('takes a decimal without the setting', async () => {
    renderField({ question_type: 'number' }, null);

    await userEvent.type(screen.getByRole('spinbutton'), '2.5');

    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});
