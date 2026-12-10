import { screen, within } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ChecklistQuestions } from './StepChecklistSection';

const questions = [
  { uuid: 'title', description: 'Individual report', question_type: 'title' },
  {
    uuid: 'assessment',
    description: 'Assessment of the proposal',
    question_type: 'text_area',
    required: true,
  },
  { uuid: 'scores', description: 'Scores', question_type: 'section' },
  {
    uuid: 'excellence',
    description: 'Score: Excellence',
    question_type: 'number',
    required: true,
    section: 'scores',
  },
  {
    uuid: 'impact',
    description: 'Score: Impact',
    question_type: 'number',
    section: 'scores',
    dependencies_info: {
      logic: 'and',
      conditions: [
        {
          question_description: 'Score: Excellence',
          operator: 'equals',
          required_value: 5,
        },
      ],
    },
  },
];

const renderQuestions = (values: Record<string, unknown>) =>
  renderWithProviders(
    <Form onSubmit={() => undefined} initialValues={values}>
      {() => (
        <ChecklistQuestions questions={questions} values={values} canEdit />
      )}
    </Form>,
  );

describe('ChecklistQuestions', () => {
  it('lays out a step form with its title and section', () => {
    renderQuestions({ compliance_excellence: 5 });
    expect(screen.getByTestId('checklist-title')).toHaveTextContent(
      'Individual report',
    );
    const section = within(screen.getByRole('region', { name: 'Scores' }));
    expect(section.getByText('Score: Excellence')).toBeInTheDocument();
    expect(section.getByText('Score: Impact')).toBeInTheDocument();
    expect(section.queryByText('Assessment of the proposal')).toBeNull();
    // No field is drawn for the title or the section.
    expect(screen.queryAllByRole('textbox')).toHaveLength(1);
  });

  it('keeps a question in a section hidden until its condition is met', () => {
    renderQuestions({ compliance_excellence: 3 });
    expect(screen.getByText('Score: Excellence')).toBeInTheDocument();
    expect(screen.queryByText('Score: Impact')).toBeNull();
  });
});
