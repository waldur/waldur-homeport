import { screen } from '@testing-library/react';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { QuestionGeneralForm } from './QuestionGeneralForm';

const renderForm = (initialValues) =>
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      mutators={{ ...arrayMutators }}
      initialValues={initialValues}
      render={({ values }) => (
        <QuestionGeneralForm values={values as any} countLimits />
      )}
    />,
  );

describe('QuestionGeneralForm count limits', () => {
  it('takes a minimum of options only for a required question', () => {
    renderForm({
      description: 'Pick',
      question_type: 'multi_select',
      options: ['Red', 'Blue'],
    });
    expect(screen.getByLabelText(/Minimum selections/i)).toBeDisabled();
    expect(
      screen.getByText(/Only a required question has a minimum/),
    ).toBeInTheDocument();
  });

  it('says at once when the minimum exceeds the options or the maximum', () => {
    renderForm({
      description: 'Pick',
      question_type: 'multi_select',
      required: true,
      options: ['Red', 'Blue'],
      min_selections: 3,
    });
    expect(
      screen.getByText('There are only 2 options to choose from.'),
    ).toBeInTheDocument();
  });

  it('suggests the Boolean type for Yes/No options', () => {
    renderForm({
      description: 'Agree?',
      question_type: 'multi_select',
      options: ['Yes', 'No'],
    });
    expect(screen.getByTestId('yes-no-options-warning')).toBeInTheDocument();
  });

  it('takes a minimum of files next to the maximum', () => {
    renderForm({
      description: 'Docs',
      question_type: 'multiple_files',
      required: true,
      min_files_count: 3,
      max_files_count: 2,
    });
    expect(screen.getByLabelText(/Minimum number of files/i)).toBeEnabled();
    expect(
      screen.getByText('The minimum cannot be greater than the maximum.'),
    ).toBeInTheDocument();
  });
});
