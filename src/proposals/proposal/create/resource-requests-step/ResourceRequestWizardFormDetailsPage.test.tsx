import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import arrayMutators from 'final-form-arrays';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ResourceRequestWizardFormDetailsPage } from './ResourceRequestWizardFormDetailsPage';

const STEPS = [
  { key: 'offering', label: 'Select offering', completed: false },
  { key: 'configure', label: 'Configure request', completed: false },
  { key: 'details', label: 'Details', completed: false },
];

const question = (overrides = {}) => ({
  uuid: 'q1',
  description: 'Partition',
  question_type: 'text_input',
  required: true,
  order: 1,
  ...overrides,
});

const renderPage = (
  data: Record<string, unknown>,
  initialValues: Record<string, unknown> = {},
  { last = false } = {},
) =>
  renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      initialValues={initialValues}
      mutators={{ ...arrayMutators }}
    >
      {() => (
        <ResourceRequestWizardFormDetailsPage
          title="Edit resource request"
          step={last ? 2 : 0}
          steps={STEPS}
          submitLabel="Create"
          onPrev={vi.fn()}
          onStep={vi.fn()}
          data={data}
        />
      )}
    </Form>,
  );

describe('ResourceRequestWizardFormDetailsPage', () => {
  it('asks the questions of the request, its saved answer filled in', () => {
    renderPage(
      { requestChecklist: { questions: [question()] } },
      { compliance_q1: 'gpu' },
    );

    expect(screen.getByText('Partition')).toBeInTheDocument();
    expect(screen.getByDisplayValue('gpu')).toBeInTheDocument();
  });

  it('hides a question its dependency does not show', () => {
    renderPage({
      requestChecklist: {
        questions: [
          question(),
          question({
            uuid: 'q2',
            description: 'GPU model',
            order: 2,
            dependencies_info: {
              logic: 'and',
              conditions: [
                {
                  question_uuid: 'q1',
                  question_description: 'Partition',
                  operator: 'equals',
                  required_value: 'gpu',
                },
              ],
            },
          }),
        ],
      },
    });

    expect(screen.getByText('Partition')).toBeInTheDocument();
    expect(screen.queryByText('GPU model')).not.toBeInTheDocument();
  });

  it('keeps Create disabled until the required questions shown are answered', async () => {
    renderPage(
      { requestChecklist: { questions: [question()] } },
      {},
      { last: true },
    );

    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();

    await userEvent.type(screen.getByRole('textbox'), 'gpu');

    // The disabled button sits in a tooltip: a new element once enabled.
    expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();
  });

  it('waits for the questions before the request can be saved', () => {
    renderPage(
      { requestChecklist: undefined, loadingChecklist: true },
      {},
      { last: true },
    );

    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
  });
});
