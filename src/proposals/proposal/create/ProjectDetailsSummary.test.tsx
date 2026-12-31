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

  it('shows the contact emails to whoever may read them', async () => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { proposal_field_config: { field_contact_emails: 'optional' } },
    } as any);
    const { unmount } = renderWithProviders(
      <ProjectDetailsSummary
        proposal={{
          ...proposal,
          contact_emails: 'pi@example.org, office@example.org',
        }}
      />,
    );
    await userEvent.click(screen.getByText('Project details'));
    const row = await screen.findByRole('definition', {
      name: 'Contact emails',
    });
    expect(row).toHaveTextContent('pi@example.org, office@example.org');
    unmount();

    // Left out of the proposal for a reviewer: no row at all.
    renderWithProviders(<ProjectDetailsSummary proposal={proposal} />);
    await userEvent.click(screen.getByText('Project details'));
    await screen.findByText('Quantum Error Correction Simulations');
    expect(screen.queryByText('Contact emails')).not.toBeInTheDocument();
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

  it("names the fields and the panel in the call's own words", async () => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: {
        proposal_field_config: {
          labels: {
            name: 'Proposal title',
            project_summary: 'Summary (abstract)',
            panel: 'Domain Panel',
          },
        },
      },
    } as any);
    renderWithProviders(
      <ProjectDetailsSummary proposal={proposal} canChangePanel />,
    );
    await userEvent.click(screen.getByText('Project details'));

    expect(await screen.findByText('Proposal title')).toBeInTheDocument();
    expect(screen.getByText('Summary (abstract)')).toBeInTheDocument();
    expect(screen.getByText('Domain Panel')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Change Domain Panel' }),
    ).toBeInTheDocument();
    // One the call left alone keeps the default.
    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.queryByText('Name')).not.toBeInTheDocument();
  });
});
