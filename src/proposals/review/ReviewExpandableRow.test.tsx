import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { proposalPublicCallsRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ReviewDetails } from './ReviewExpandableRow';

const review = {
  uuid: 'review-1',
  summary_score: 4,
  summary_public_comment: 'Sound methodology.',
} as any;

describe('ReviewDetails', () => {
  it('shows the private comment to whom the API returns it', () => {
    renderWithProviders(
      <ReviewDetails
        review={{ ...review, summary_private_comment: 'For the panel.' }}
      />,
    );

    expect(screen.getByText(/Private comment/)).toBeInTheDocument();
    expect(screen.getByText('For the panel.')).toBeInTheDocument();
  });

  it('leaves the row out for the applicant, who never gets it', () => {
    renderWithProviders(<ReviewDetails review={review} />);

    expect(screen.getByText('Sound methodology.')).toBeInTheDocument();
    expect(screen.queryByText(/Private comment/)).not.toBeInTheDocument();
  });

  it('tells the call team why a review was sent back', () => {
    renderWithProviders(
      <ReviewDetails
        review={{
          ...review,
          state: 'rejected',
          rejection_cause: 'declined',
          decline_reason: 'I work with the PI.',
        }}
      />,
    );

    expect(screen.getByText('Declined by the reviewer')).toBeInTheDocument();
    expect(screen.getByText('I work with the PI.')).toBeInTheDocument();
  });

  it('shows a dash when the reviewer gave no reason', () => {
    renderWithProviders(
      <ReviewDetails
        review={{
          ...review,
          state: 'rejected',
          rejection_cause: 'expired',
          decline_reason: '',
        }}
      />,
    );

    expect(
      screen.getByText('Not submitted before its deadline'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Reviewer's reason/)).toBeInTheDocument();
    // What a screen reader reads for the dash; the only empty row.
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('Not specified')).toBeInTheDocument();
  });

  it('does not tell the applicant, who never gets the reason', () => {
    renderWithProviders(
      <ReviewDetails
        review={{ ...review, state: 'rejected', rejection_cause: 'declined' }}
      />,
    );

    expect(
      screen.queryByText('Declined by the reviewer'),
    ).not.toBeInTheDocument();
  });

  it('lists each criterion with its score', () => {
    renderWithProviders(
      <ReviewDetails
        review={{
          ...review,
          criteria: [
            { uuid: 'b', name: 'Impact', order: 2, weight: 1 },
            { uuid: 'a', name: 'Excellence', order: 1, weight: 1 },
          ],
          criteria_scores: { a: 5 },
        }}
      />,
    );

    const excellence = screen.getByText(/^Excellence/);
    const impact = screen.getByText(/^Impact/);
    expect(
      excellence.compareDocumentPosition(impact) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText('(5/5)')).toBeInTheDocument();
    expect(screen.queryByText(/%\)/)).not.toBeInTheDocument();
  });

  it("names a criterion's share when the criteria weigh differently", () => {
    renderWithProviders(
      <ReviewDetails
        review={{
          ...review,
          criteria: [
            { uuid: 'a', name: 'Excellence', order: 1, weight: 3 },
            { uuid: 'b', name: 'Impact', order: 2, weight: 1 },
          ],
          criteria_scores: { a: 5, b: 2 },
        }}
      />,
    );

    expect(screen.getByText(/Excellence \(75%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Impact \(25%\)/)).toBeInTheDocument();
  });

  it("names the fields commented on in the call's own words", async () => {
    vi.mocked(proposalPublicCallsRetrieve).mockResolvedValue({
      data: { proposal_field_config: { labels: { name: 'Proposal title' } } },
    } as any);
    renderWithProviders(
      <ReviewDetails
        review={{
          ...review,
          call_uuid: 'call-1',
          comment_project_title: 'Too long.',
          comment_project_summary: 'Clear.',
        }}
      />,
    );

    expect(await screen.findByText(/^Proposal title/)).toBeInTheDocument();
    expect(screen.getByText(/^Project summary/)).toBeInTheDocument();
  });
});
