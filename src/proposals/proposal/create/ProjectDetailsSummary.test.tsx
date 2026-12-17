import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalPublicCallsRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ProjectDetailsSummary } from './ProjectDetailsSummary';

const proposal = {
  uuid: 'proposal-1',
  call_uuid: 'call-1',
  name: 'Quantum Error Correction Simulations',
  project_summary: 'HPC resources for error correction codes.',
  description: 'First paragraph.\nSecond paragraph.',
  panel_name: 'Physics',
} as any;

describe('ProjectDetailsSummary', () => {
  beforeEach(() => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { proposal_field_config: null },
    } as any);
  });

  // Nobody types into a submitted proposal here: an input would look like
  // one they could, and take focus and a caret when clicked.
  it('shows the answers as text, not as fields', async () => {
    renderWithProviders(
      <ProjectDetailsSummary proposal={proposal} onAddCommentClick={vi.fn()} />,
    );
    await userEvent.click(screen.getByText('Project details'));

    expect(
      await screen.findByText('Quantum Error Correction Simulations'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('HPC resources for error correction codes.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/First paragraph\.\s+Second paragraph\./),
    ).toBeInTheDocument();
    expect(screen.getByText('Physics')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it("shows a reviewer's comment under its field and adds one to it", async () => {
    const onAddCommentClick = vi.fn();
    const review = {
      uuid: 'review-1',
      state: 'in_review',
      reviewer_full_name: 'Albert Einstein',
      comment_project_summary: 'Explain the coherence method.',
    } as any;
    renderWithProviders(
      <ProjectDetailsSummary
        proposal={proposal}
        reviews={[review]}
        onAddCommentClick={onAddCommentClick}
      />,
    );
    await userEvent.click(screen.getByText('Project details'));

    // The comment sits in the Summary row, not the others. A row's value
    // cell, actions included, is named by its label.
    const summaryRow = await screen.findByRole('definition', {
      name: 'Summary',
    });
    expect(
      within(summaryRow).getByText('Explain the coherence method.'),
    ).toBeInTheDocument();
    const nameRow = screen.getByRole('definition', { name: 'Name' });
    expect(
      within(nameRow).queryByText('Explain the coherence method.'),
    ).not.toBeInTheDocument();

    await userEvent.click(
      within(summaryRow).getByRole('button', { name: 'Add comment' }),
    );
    expect(onAddCommentClick).toHaveBeenCalledWith({
      commentField: 'comment_project_summary',
      label: 'Summary',
    });
  });
});
