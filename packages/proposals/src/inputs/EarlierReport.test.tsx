import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsEarlierReportsList } from 'waldur-js-client';

import { EarlierReport } from './EarlierReport';

const report = {
  step_name: 'Consensus report',
  completed_on: '2026-10-01',
  answers: [
    {
      question_uuid: 'q1',
      question_description: 'Strengths',
      question_type: 'text_area',
      answer_data: 'Sound',
      answer_display: 'Sound',
    },
  ],
  decision_outcome: 'declined',
  decision_feedback: 'Too few details.',
};

const render = (starts = true) =>
  renderWithProviders(
    <EarlierReport
      proposalUuid="p"
      step={{ call_step_uuid: 's', starts_from_resubmission: starts }}
    />,
  );
const list = vi.mocked(proposalProposalsEarlierReportsList);

describe('EarlierReport', () => {
  beforeEach(() => {
    list.mockReset().mockResolvedValue({ data: [report] } as any);
  });

  it('shows the earlier answers and the decision', async () => {
    render();
    expect(await screen.findByText('Sound')).toBeInTheDocument();
    expect(screen.getByText('Too few details.')).toBeInTheDocument();
    expect(list.mock.calls[0][0].query).toEqual({ step_uuid: 's' });
  });

  it('is not asked for on a step that starts from none', () => {
    render(false);
    expect(list).not.toHaveBeenCalled();
    expect(screen.queryByTestId('earlier-report')).toBeNull();
  });

  it('says when the earlier proposal has no such report', async () => {
    list.mockResolvedValue({ data: [] } as any);
    render();
    expect(
      await screen.findByText(/has no report from this step/),
    ).toBeInTheDocument();
  });

  it('loads again after a failure', async () => {
    list.mockRejectedValueOnce(new Error('down'));
    render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Try again' }),
    );
    expect(await screen.findByText('Sound')).toBeInTheDocument();
  });

  it('shows nothing to whoever is refused it', async () => {
    list.mockRejectedValue({ response: { status: 403 } });
    render();
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(screen.queryByTestId('earlier-report')).toBeNull();
  });
});
