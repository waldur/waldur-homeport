import { screen } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { QuestionGeneralForm } from './QuestionGeneralForm';

const renderForm = (initialValues, pageLimit = true) =>
  renderWithProviders(
    <Form
      onSubmit={() => undefined}
      initialValues={initialValues}
      render={({ values }) => (
        <QuestionGeneralForm values={values as any} pageLimit={pageLimit} />
      )}
    />,
  );

describe('QuestionGeneralForm PDF page limit', () => {
  it('takes a page limit on a PDF-only question', () => {
    renderForm({
      description: 'Plan',
      question_type: 'file',
      allowed_file_types: ['.pdf'],
    });
    expect(screen.getByLabelText(/Maximum PDF pages/i)).toBeEnabled();
  });

  it('says why a question accepting other files takes none', () => {
    renderForm({
      description: 'Plan',
      question_type: 'multiple_files',
      allowed_file_types: ['.pdf', '.docx'],
    });
    expect(screen.getByLabelText(/Maximum PDF pages/i)).toBeDisabled();
    expect(
      screen.getByText(/Pages are counted in PDF files only/),
    ).toBeInTheDocument();
  });

  it('is not shown in an editor that does not save it', () => {
    renderForm(
      {
        description: 'Plan',
        question_type: 'file',
        allowed_file_types: ['.pdf'],
      },
      false,
    );
    expect(
      screen.queryByLabelText(/Maximum PDF pages/i),
    ).not.toBeInTheDocument();
  });
});
