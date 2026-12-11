import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DASH_ESCAPE_CODE } from '@/table/constants';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ProposalDetailsOverviewStep } from './ProposalDetailsOverviewStep';

const baseProposal = {
  call_name: 'Battery Materials Call',
  created_by_name: 'Jane Roe',
} as any;

const renderStep = (proposal: any, params: Record<string, unknown> = {}) =>
  renderWithProviders(
    <ProposalDetailsOverviewStep
      {...({ id: 'overview', params: { proposal, ...params } } as any)}
    />,
  );

describe('ProposalDetailsOverviewStep', () => {
  it('renders round deadline and reference for a round-bound proposal', () => {
    renderStep({
      ...baseProposal,
      round: { name: 'Round 1', cutoff_time: '2026-01-01T00:00:00Z' },
    });

    expect(screen.getByText('Details overview')).toBeInTheDocument();
    expect(screen.getByText('Battery Materials Call')).toBeInTheDocument();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
  });

  // Regression: a proposal whose round is null (pre-engine / removed round) must
  // not crash the reviewer's review page (F4.3) — round.* is optional-chained.
  it('renders without crashing when round is null', () => {
    renderStep({ ...baseProposal, round: null });

    expect(screen.getByText('Details overview')).toBeInTheDocument();
    expect(screen.getByText('Battery Materials Call')).toBeInTheDocument();
    // No round name is shown, and the reference falls back to a dash rather
    // than throwing.
    expect(screen.queryByText('Round 1')).not.toBeInTheDocument();
    expect(screen.getAllByText(DASH_ESCAPE_CODE).length).toBeGreaterThan(0);
  });

  // Evaluators may receive the proposal without the applicant's name when the
  // call conceals it. Field already renders nothing for an empty value, so
  // what is at stake is its grid column: left in, it would hold a blank cell.
  it('leaves no empty column when the applicant name is concealed', () => {
    const { container } = renderStep({
      call_name: 'Battery Materials Call',
      round: null,
    });

    expect(screen.getByText('Battery Materials Call')).toBeInTheDocument();
    expect(screen.queryByText(/Created by/)).not.toBeInTheDocument();
    // The grid columns carry no role to query them by.
    // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
    const columns = Array.from(container.querySelectorAll('.grid > div'));
    expect(columns.length).toBeGreaterThan(0);
    columns.forEach((column) => expect(column).not.toBeEmptyDOMElement());
  });

  it('offers the applicant the reviews shared with them', () => {
    renderStep(
      { ...baseProposal, round: null },
      { applicantReadsReviews: true },
    );

    expect(screen.getByRole('button', { name: 'Reviews' })).toBeInTheDocument();
  });

  it('offers nobody else the reviews without a review step', () => {
    renderStep(
      { ...baseProposal, round: null },
      { canViewReviews: true, workflowStates: [] },
    );

    expect(
      screen.queryByRole('button', { name: 'Reviews' }),
    ).not.toBeInTheDocument();
  });

  it('shows the creator to viewers who may see it', () => {
    renderStep({ ...baseProposal, round: null });

    expect(screen.getByText('Jane Roe')).toBeInTheDocument();
  });

  describe('links to the call', () => {
    const proposal = { ...baseProposal, round: { name: 'Round 1' } };
    const managedCall = { uuid: 'call-uuid' };
    const links = () =>
      screen.queryAllByText(/Battery Materials Call|Round 1/, {
        selector: 'a',
      });

    it('are there for the call team', () => {
      vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
      renderStep(proposal, { managedCall });
      expect(links()).toHaveLength(2);
    });

    it('are left out for someone its pages refuse', () => {
      vi.mocked(useUser).mockReturnValue({ permissions: [] } as any);
      renderStep(proposal, { managedCall });
      expect(links()).toHaveLength(0);
    });

    it("are left out of the applicant's view", () => {
      vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
      renderStep(proposal);
      expect(links()).toHaveLength(0);
    });
  });
});
