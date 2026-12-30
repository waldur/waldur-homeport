import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getAnsweredForm } from './answeredForm';
import { ComplianceAnswers } from './ComplianceAnswers';

const onlyIfAi = {
  logic: 'and',
  conditions: [
    { question_uuid: 'ai', operator: 'equals', required_value: true },
  ],
};

const form = (usesAi: boolean) =>
  [
    {
      uuid: 'ai',
      question_type: 'boolean',
      description: 'Uses AI',
      existing_answer: { answer_data: usesAi },
    },
    {
      uuid: 'details',
      question_type: 'text_input',
      description: 'AI details',
      dependencies_info: onlyIfAi,
      existing_answer: { answer_data: 'kept details' },
    },
    {
      uuid: 'tools',
      question_type: 'repeating_group',
      description: 'Tools',
      children: [
        { uuid: 'tool', question_type: 'text_input', description: 'Tool' },
        {
          uuid: 'model',
          question_type: 'text_input',
          description: 'Model',
          dependencies_info: onlyIfAi,
        },
      ],
      existing_answer: {
        answer_data: [{ tool: 'Compiler', model: 'kept model' }],
      },
    },
  ] as any[];

describe('ComplianceAnswers', () => {
  it('shows every answer the conditions allow', () => {
    render(<ComplianceAnswers {...getAnsweredForm(form(true))} />);
    expect(screen.getByText('kept details')).toBeInTheDocument();
    expect(screen.getByText('kept model')).toBeInTheDocument();
  });

  it('leaves out kept answers a condition hides, in a group too', () => {
    render(<ComplianceAnswers {...getAnsweredForm(form(false))} />);
    expect(screen.getByText('Compiler')).toBeInTheDocument();
    expect(screen.queryByText('kept details')).not.toBeInTheDocument();
    expect(screen.queryByText('Model')).not.toBeInTheDocument();
    expect(screen.queryByText('kept model')).not.toBeInTheDocument();
  });
});
