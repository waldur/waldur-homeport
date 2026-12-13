import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ChecklistQuestionInput } from './ChecklistQuestionInput';

const plan = {
  uuid: 'plan',
  description: 'Project plan',
  question_type: 'file',
  required: true,
  allowed_file_types: ['.pdf'],
  allowed_mime_types: ['application/pdf'],
  max_pdf_pages: 3,
};

// What the backend names when it refuses the file (see complianceErrorsByField).
const REFUSAL = 'Project plan: “plan.pdf” has 4 pages, limit 3.';

const renderPlan = () =>
  renderWithProviders(
    <Form
      onSubmit={() => ({ compliance_plan: [REFUSAL] })}
      initialValues={{
        compliance_plan: { name: 'plan.pdf', content: 'JVBERi0=' },
      }}
      render={({ handleSubmit }) => (
        <form onSubmit={handleSubmit}>
          <ChecklistQuestionInput question={plan} name="compliance_plan" />
          <button type="submit">Save</button>
        </form>
      )}
    />,
  );

describe('a PDF question with a page limit', () => {
  it('states the limit in the upload hint', () => {
    renderPlan();
    expect(screen.getByText('(PDF, max. 3 pages)')).toBeInTheDocument();
  });

  it('shows the backend refusal under the field', async () => {
    const user = userEvent.setup();
    renderPlan();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(REFUSAL)).toBeInTheDocument();
  });
});
