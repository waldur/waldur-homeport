import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';
import { ProposalFieldLabels } from 'waldur-js-client';

import { getFieldStates } from '../configuration/projectDetailsFields';

import { ProjectDetailsFields } from './ProjectDetailsFields';

const renderFields = (labels?: ProposalFieldLabels) =>
  renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      mutators={{ ...arrayMutators }}
      render={() => (
        <ProjectDetailsFields
          call={{ proposal_field_config: { labels } }}
          states={getFieldStates(undefined, true)}
        />
      )}
    />,
  );

describe('ProjectDetailsFields', () => {
  it('uses the default labels where the call sets none', () => {
    renderFields();
    expect(screen.getByLabelText(/^Name/)).toHaveAttribute(
      'placeholder',
      'Enter a name...',
    );
    expect(screen.getByText('Science fields')).toBeInTheDocument();
    expect(
      screen.getByText('Upload supporting documentation'),
    ).toBeInTheDocument();
  });

  it("names the fields in the call's own words", () => {
    renderFields({
      name: 'Proposal title',
      science_fields: 'Research field',
      supporting_documentation: 'Annexes',
    });
    // The hint names the default field.
    expect(screen.getByLabelText(/^Proposal title/)).not.toHaveAttribute(
      'placeholder',
    );
    expect(screen.getByText('Research field')).toBeInTheDocument();
    expect(screen.queryByText('Add science field')).not.toBeInTheDocument();
    expect(screen.getByText('Annexes')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Summary/)).toHaveAttribute(
      'placeholder',
      'Enter a summary...',
    );
  });
});
