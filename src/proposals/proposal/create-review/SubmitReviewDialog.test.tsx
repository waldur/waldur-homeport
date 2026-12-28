import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalReviewsPartialUpdate,
  proposalReviewsSubmit,
} from 'waldur-js-client';

import { ProposalReview } from '@/proposals/types';
import { renderWithProviders } from '@/test/harness';

import { SubmitReviewDialog } from './SubmitReviewDialog';

const EXCELLENCE = 'a'.repeat(32);
const IMPACT = 'b'.repeat(32);

const criterion = (uuid: string, name: string, order: number, weight = 1) => ({
  uuid,
  name,
  order,
  weight,
});

const makeReview = (overrides: Partial<ProposalReview> = {}) =>
  ({
    uuid: 'review-1',
    summary_score: null,
    summary_public_comment: '',
    summary_private_comment: '',
    coi_confirmed: false,
    coi_confirmation_required: false,
    criteria: [],
    criteria_scores: {},
    ...overrides,
  }) as unknown as ProposalReview;

const render = (review: ProposalReview) =>
  renderWithProviders(<SubmitReviewDialog resolve={{ review }} />);

const rate = (
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  stars: string,
) =>
  user.click(
    within(screen.getByRole('radiogroup', { name })).getByRole('radio', {
      name: stars,
    }),
  );

const submitButton = () =>
  screen.getByRole('button', { name: 'Submit review' });

describe('SubmitReviewDialog', () => {
  beforeEach(() => {
    vi.mocked(proposalReviewsPartialUpdate).mockResolvedValue({} as any);
    vi.mocked(proposalReviewsSubmit).mockResolvedValue({} as any);
  });

  it('rates a step without criteria with a single score', async () => {
    render(makeReview());
    const user = userEvent.setup();

    expect(
      screen.getByRole('radiogroup', { name: 'Rate' }),
    ).toBeInTheDocument();
    await rate(user, 'Rate', '4 stars');
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() =>
      expect(proposalReviewsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: {
          summary_score: 4,
          summary_public_comment: '',
          summary_private_comment: '',
        },
      }),
    );
  });

  it('lists the criteria in order, with their saved scores', () => {
    render(
      makeReview({
        criteria: [
          criterion(IMPACT, 'Impact', 2),
          criterion(EXCELLENCE, 'Excellence', 1),
        ],
        criteria_scores: { [EXCELLENCE]: 3 },
      }),
    );

    expect(
      screen
        .getAllByRole('radiogroup')
        .map((group) => group.getAttribute('aria-label')),
    ).toEqual(['Excellence', 'Impact']);
    expect(
      within(screen.getByRole('radiogroup', { name: 'Excellence' })).getByRole(
        'radio',
        { name: '3 stars' },
      ),
    ).toBeChecked();
    expect(screen.queryByRole('radiogroup', { name: 'Rate' })).toBeNull();
  });

  it('holds the submission back until every criterion is rated', async () => {
    render(
      makeReview({
        criteria: [
          criterion(EXCELLENCE, 'Excellence', 1),
          criterion(IMPACT, 'Impact', 2),
        ],
      }),
    );
    const user = userEvent.setup();

    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveAccessibleDescription(
      'Rate every criterion to submit: Excellence, Impact.',
    );
    await rate(user, 'Excellence', '4 stars');
    expect(submitButton()).toHaveAccessibleDescription(
      'Rate every criterion to submit: Impact.',
    );
    await rate(user, 'Impact', '2 stars');
    expect(submitButton()).toBeEnabled();
  });

  it('shows the plain average while the criteria weigh the same', async () => {
    render(
      makeReview({
        criteria: [
          criterion(EXCELLENCE, 'Excellence', 1),
          criterion(IMPACT, 'Impact', 2),
        ],
      }),
    );
    const user = userEvent.setup();

    expect(
      screen.getByText('The overall score is the average of the criteria.'),
    ).toBeInTheDocument();
    await rate(user, 'Excellence', '5 stars');
    await rate(user, 'Impact', '2 stars');
    // 3.5 rounds half up.
    expect(screen.getByText('Overall score: 4 of 5')).toBeInTheDocument();
  });

  it('weighs the criteria by their weights and shows their shares', async () => {
    render(
      makeReview({
        criteria: [
          criterion(EXCELLENCE, 'Excellence', 1, 3),
          criterion(IMPACT, 'Impact', 2, 1),
        ],
      }),
    );
    const user = userEvent.setup();

    expect(
      screen.getByText(
        'The overall score is the weighted average of the criteria.',
      ),
    ).toBeInTheDocument();
    await rate(user, 'Excellence (75%)', '5 stars');
    await rate(user, 'Impact (25%)', '1 star');
    // (3 * 5 + 1 * 1) / 4
    expect(screen.getByText('Overall score: 4 of 5')).toBeInTheDocument();
  });

  it('saves the criteria scores, then submits the review', async () => {
    render(
      makeReview({
        criteria: [
          criterion(EXCELLENCE, 'Excellence', 1),
          criterion(IMPACT, 'Impact', 2),
        ],
        criteria_scores: { [EXCELLENCE]: 4 },
      }),
    );
    const user = userEvent.setup();

    await rate(user, 'Impact', '5 stars');
    await user.click(submitButton());

    await waitFor(() =>
      expect(proposalReviewsSubmit).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: {},
      }),
    );
    expect(proposalReviewsPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'review-1' },
      body: {
        criteria_scores: { [EXCELLENCE]: 4, [IMPACT]: 5 },
        summary_public_comment: '',
        summary_private_comment: '',
      },
    });
    expect(
      vi.mocked(proposalReviewsPartialUpdate).mock.invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(proposalReviewsSubmit).mock.invocationCallOrder[0],
    );
  });

  it('asks for the conflict-of-interest confirmation when the call needs it', async () => {
    render(makeReview({ coi_confirmation_required: true, summary_score: 3 }));
    const user = userEvent.setup();

    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveAccessibleDescription(
      'Confirm absence of conflict of interest to submit.',
    );
    await user.click(
      screen.getByLabelText(
        'I confirm I have no conflict of interest with this proposal',
      ),
    );
    expect(submitButton()).toBeEnabled();
    await user.click(submitButton());

    await waitFor(() =>
      expect(proposalReviewsSubmit).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: { coi_confirmed: true },
      }),
    );
  });

  it('does not ask again for a confirmation given when accepting', async () => {
    render(
      makeReview({
        coi_confirmation_required: true,
        coi_confirmed: true,
        coi_declaration_text: 'No ties to the applicants.',
        summary_score: 3,
      }),
    );
    const user = userEvent.setup();

    expect(screen.queryByText('No ties to the applicants.')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    await user.click(submitButton());

    await waitFor(() =>
      expect(proposalReviewsSubmit).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: {},
      }),
    );
  });

  it('scores a half-point scale from a row of its scores, 0 among them', async () => {
    render(
      makeReview({
        score_scale: { min: 0, max: 5, step: 0.5 },
        criteria: [
          criterion(EXCELLENCE, 'Excellence', 1),
          criterion(IMPACT, 'Impact', 2),
        ],
      }),
    );
    const user = userEvent.setup();

    const scores = within(
      screen.getByRole('radiogroup', { name: 'Excellence' }),
    ).getAllByRole('radio');
    expect(scores.map((score) => score.textContent)).toEqual([
      '0',
      '0.5',
      '1',
      '1.5',
      '2',
      '2.5',
      '3',
      '3.5',
      '4',
      '4.5',
      '5',
    ]);
    await rate(user, 'Excellence', '0');
    expect(submitButton()).toHaveAccessibleDescription(
      'Rate every criterion to submit: Impact.',
    );
    await rate(user, 'Impact', '3.5');
    // 1.75 is half way between 1.5 and 2, and rounds up.
    expect(screen.getByText('Overall score: 2 of 5')).toBeInTheDocument();
    expect(submitButton()).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() =>
      expect(proposalReviewsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: {
          criteria_scores: { [EXCELLENCE]: 0, [IMPACT]: 3.5 },
          summary_public_comment: '',
          summary_private_comment: '',
        },
      }),
    );
  });

  it('shows a saved score of 0 as given', () => {
    render(
      makeReview({
        score_scale: { min: 0, max: 5, step: 0.5 },
        criteria: [criterion(EXCELLENCE, 'Excellence', 1)],
        criteria_scores: { [EXCELLENCE]: 0 },
      }),
    );

    expect(
      within(screen.getByRole('radiogroup', { name: 'Excellence' })).getByRole(
        'radio',
        { name: '0' },
      ),
    ).toBeChecked();
    expect(submitButton()).toBeEnabled();
  });

  it('takes a typed score on a scale too long for a row', async () => {
    render(makeReview({ score_scale: { min: 0, max: 100, step: 1 } }));
    const user = userEvent.setup();

    expect(screen.queryByRole('radiogroup', { name: 'Rate' })).toBeNull();
    await user.type(screen.getByRole('spinbutton', { name: 'Rate' }), '73');
    expect(screen.getByText('of 100')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save as draft' }));

    await waitFor(() =>
      expect(proposalReviewsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'review-1' },
        body: {
          summary_score: 73,
          summary_public_comment: '',
          summary_private_comment: '',
        },
      }),
    );
  });

  it('refuses a typed score between the steps before saving it', async () => {
    vi.mocked(proposalReviewsPartialUpdate).mockClear();
    render(makeReview({ score_scale: { min: 0, max: 100, step: 0.5 } }));
    const user = userEvent.setup();

    await user.type(screen.getByRole('spinbutton', { name: 'Rate' }), '72.3');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'A score is a number from 0 to 100 in steps of 0.5.',
    );
    expect(
      screen.getByRole('button', { name: 'Save as draft' }),
    ).toBeDisabled();
    expect(submitButton()).toBeDisabled();
    expect(proposalReviewsPartialUpdate).not.toHaveBeenCalled();

    await user.clear(screen.getByRole('spinbutton', { name: 'Rate' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Rate' }), '72.5');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(submitButton()).toBeEnabled();
  });

  it('sums the criteria where the call does, out of the most they reach', async () => {
    render(
      makeReview({
        criteria: [
          criterion(EXCELLENCE, 'Excellence', 1),
          criterion(IMPACT, 'Impact', 2),
        ],
        score_aggregation: 'sum',
        summary_score_max: 10,
      }),
    );
    const user = userEvent.setup();
    expect(
      screen.getByText('The overall score is the sum of the criteria.'),
    ).toBeInTheDocument();
    await rate(user, 'Excellence', '4 stars');
    await rate(user, 'Impact', '3 stars');
    expect(screen.getByText('Overall score: 7 of 10')).toBeInTheDocument();
  });
});
