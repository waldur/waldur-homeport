import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { ChecklistQuestionList } from './ChecklistLayout';
import { ChecklistQuestionInput } from './ChecklistQuestionInput';
import { FormQuestionsContext } from './SumAnswerField';

const hex = (n: number) => n.toString(16).padStart(32, '0');

const score = (n: number, description: string) => ({
  uuid: hex(n),
  description,
  question_type: 'number',
});

const total = {
  uuid: hex(9),
  description: 'Overall score',
  question_type: 'number',
  sum_of: [hex(1), hex(2)],
};

const questions = [score(1, 'Excellence'), score(2, 'Impact'), total];

const renderForm = (initialValues = {}) =>
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      initialValues={initialValues}
      render={() => (
        <ChecklistQuestionList
          questions={questions}
          renderQuestion={(question) => (
            <ChecklistQuestionInput
              question={question}
              name={`compliance_${question.uuid}`}
            />
          )}
        />
      )}
    />,
  );

describe('A sum question', () => {
  it('is read-only and names what it adds up', () => {
    renderForm();
    const sum = screen.getByTestId('sum-answer');
    expect(sum).toHaveAttribute('readonly');
    expect(sum).toHaveValue('');
    expect(screen.getByTestId('sum-answer-hint')).toHaveTextContent(
      'The sum of: Excellence, Impact.',
    );
  });

  it('follows its inputs as they are answered', async () => {
    renderForm({ [`compliance_${hex(1)}`]: 4.5 });
    expect(screen.getByTestId('sum-answer')).toHaveValue('4.5');
    await userEvent.type(screen.getByLabelText('Impact'), '3');
    expect(screen.getByTestId('sum-answer')).toHaveValue('7.5');
  });

  it('adds nothing for an input the form does not show', () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        initialValues={{
          [`compliance_${hex(1)}`]: 4,
          [`compliance_${hex(2)}`]: 3,
          [`compliance_${hex(9)}`]: 7,
        }}
        render={() => (
          <ChecklistQuestionList
            questions={[score(1, 'Excellence'), total]}
            renderQuestion={(question) => (
              <ChecklistQuestionInput
                question={question}
                name={`compliance_${question.uuid}`}
              />
            )}
          />
        )}
      />,
    );
    expect(screen.getByTestId('sum-answer')).toHaveValue('4');
  });

  it('adds up inputs shown in another part of the form', async () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        initialValues={{ [`compliance_${hex(1)}`]: 4 }}
        render={() => (
          <FormQuestionsContext.Provider value={questions}>
            <ChecklistQuestionList
              questions={[score(2, 'Impact')]}
              renderQuestion={(question) => (
                <ChecklistQuestionInput
                  question={question}
                  name={`compliance_${question.uuid}`}
                />
              )}
            />
            <ChecklistQuestionList
              questions={[total]}
              renderQuestion={(question) => (
                <ChecklistQuestionInput
                  question={question}
                  name={`compliance_${question.uuid}`}
                />
              )}
            />
          </FormQuestionsContext.Provider>
        )}
      />,
    );
    expect(screen.getByTestId('sum-answer')).toHaveValue('4');
    await userEvent.type(screen.getByLabelText('Impact'), '3');
    expect(screen.getByTestId('sum-answer')).toHaveValue('7');
  });

  it('shows the stored sum outside a form that lists its questions', () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        initialValues={{ [`compliance_${hex(9)}`]: 11 }}
        render={() => (
          <ChecklistQuestionInput
            question={total}
            name={`compliance_${total.uuid}`}
          />
        )}
      />,
    );
    expect(screen.getByTestId('sum-answer')).toHaveValue('11');
  });
});
