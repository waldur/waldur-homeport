import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { proposalProposalsChecklistRetrieve } from 'waldur-js-client';

import { proposalHasCompliance } from '@/proposals/proposal/create/complianceUtils';
import { renderWithProviders } from '@/test/harness';

import { ReviewComplianceStep } from './ReviewComplianceStep';
import { createReviewSteps } from './steps';

describe('createReviewSteps', () => {
  it('has no compliance section when the proposal has no checklist', () => {
    expect(createReviewSteps(false).map((step) => step.id)).toEqual([
      'step-general',
      'step-project',
      'step-resource-requests',
      'step-team',
      'step-activity',
    ]);
  });

  it('adds the compliance section after project details', () => {
    expect(createReviewSteps(true).map((step) => step.id)).toEqual([
      'step-general',
      'step-project',
      'step-compliance',
      'step-resource-requests',
      'step-team',
      'step-activity',
    ]);
  });
});

describe('proposalHasCompliance', () => {
  it('is false for a proposal submitted without a checklist', () => {
    expect(proposalHasCompliance({ compliance_status: null })).toBe(false);
    expect(proposalHasCompliance(undefined)).toBe(false);
  });

  it('is true once the proposal carries a compliance status', () => {
    expect(
      proposalHasCompliance({ compliance_status: { is_completed: true } }),
    ).toBe(true);
  });
});

describe('ReviewComplianceStep', () => {
  const proposal = { uuid: 'proposal-1', compliance_status: {} } as any;
  const renderStep = () =>
    renderWithProviders(
      <ReviewComplianceStep
        {...({ id: 'step-compliance', params: { proposal } } as any)}
      />,
    );

  it('shows the applicant answers to a reviewer who may read them', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        questions: [
          {
            uuid: 'q-1',
            description: 'Does the project handle personal data?',
            question_type: 'boolean',
            existing_answer: { answer_data: false },
          },
        ],
      },
    } as any);

    renderStep();

    expect(
      await screen.findByText('Does the project handle personal data?'),
    ).toBeInTheDocument();
    // The whole form: the card hides what the answers hide itself.
    expect(proposalProposalsChecklistRetrieve).toHaveBeenCalledWith({
      path: { uuid: 'proposal-1' },
      query: { include_all: true },
    });
  });

  it('says so when the form shown asks nothing', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        questions: [
          {
            uuid: 't',
            description: 'Before you start',
            question_type: 'title',
          },
          { uuid: 'i', description: 'Text', question_type: 'instructions' },
        ],
      },
    } as any);

    renderStep();

    expect(
      await screen.findByText('No questions to show.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Before you start')).toBeNull();
  });

  it('shows a form with sections as a box per section', async () => {
    const question = (uuid: string, section: string, answer: string) => ({
      uuid,
      description: `Question ${uuid}`,
      question_type: 'text_input',
      section,
      existing_answer: { answer_data: answer },
    });
    const section = (uuid: string, description: string) => ({
      uuid,
      description,
      question_type: 'section',
      section: null,
      existing_answer: null,
    });
    vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
      data: {
        checklist: { uuid: 'form', name: 'Eligibility form' },
        questions: [
          section('s1', 'Institution'),
          question('a1', 's1', 'Tartu'),
          section('s2', 'Funding'),
          question('b1', 's2', 'Grant'),
        ],
      },
    } as any);

    renderStep();
    await userEvent.click(
      await screen.findByRole('button', { name: /^Application form/ }),
    );

    const boxes = within(
      await screen.findByTestId('application-form-boxes'),
    ).getAllByRole('region');
    expect(boxes.map((box) => box.getAttribute('aria-label'))).toEqual([
      'Institution',
      'Funding',
    ]);
    expect(within(boxes[1]).getByText('Grant')).toBeInTheDocument();
  });

  it('hides itself when the backend denies access', async () => {
    vi.mocked(proposalProposalsChecklistRetrieve).mockRejectedValue({
      response: { status: 403, data: { detail: 'Not allowed.' } },
    });

    const { container } = renderStep();

    // Nothing at all; the page leaves it out of its navigation too.
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
