import { renderWithProviders } from '@/test/harness';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalPublicCallsRetrieve } from 'waldur-js-client';

import { ProjectDetailsSummary } from './ProjectDetailsSummary';
import { SectionOpenProvider } from './sectionOpen';

const proposal = {
  uuid: 'proposal-1',
  call_uuid: 'call-1',
  name: 'Quantum simulations',
  project_summary: 'Error correction codes.',
  supporting_documentation: [{ uuid: 'doc-1', file_name: 'plan.pdf' }],
} as any;

const renderSummary = (props = {}) =>
  renderWithProviders(
    <SectionOpenProvider value={{ isOpen: () => true, setOpen: vi.fn() }}>
      <ProjectDetailsSummary
        proposal={proposal}
        scienceDomainsEnabled
        {...props}
      />
    </SectionOpenProvider>,
  );

describe('ProjectDetailsSummary', () => {
  beforeEach(() => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { proposal_field_config: null },
    } as any);
  });

  it('reads as plain text when a frontend adds nothing to it', async () => {
    renderSummary({ documents: <span>plan.pdf</span> });
    expect(await screen.findByText('Quantum simulations')).toBeInTheDocument();
    expect(screen.getByText('plan.pdf')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    // Neither a comment nor a change of what the call team decides.
    expect(
      within(screen.getByRole('definition', { name: 'Name' })).queryByRole(
        'button',
      ),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Evaluation track')).not.toBeInTheDocument();
  });

  it("puts a frontend's comments and actions on the field they are for", async () => {
    renderSummary({
      reviewParts: ({ commentField, label }) =>
        commentField === 'comment_project_summary'
          ? { comments: <p>Too short.</p>, actions: <button>{label}</button> }
          : {},
    });
    const row = await screen.findByRole('definition', { name: 'Summary' });
    expect(within(row).getByText('Too short.')).toBeInTheDocument();
    expect(
      within(row).getByRole('button', { name: 'Summary' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Too short.')).toHaveLength(1);
  });

  it('speaks to the applicant only on their own proposal', async () => {
    const { unmount } = renderSummary({ onTeam: true });
    expect(
      await screen.findByText('Basic information about your research project.'),
    ).toBeInTheDocument();
    unmount();
    renderSummary();
    expect(
      await screen.findByText('Basic information about the research project.'),
    ).toBeInTheDocument();
  });
});
