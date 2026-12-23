import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StepScore } from 'waldur-js-client';

import { ScoreGateAlert } from './ScoreGate';
import {
  describePassingLineFailures,
  formatStepScore,
  PassingLineAlert,
  StepScoreValue,
} from './StepScore';

const below: StepScore = {
  step_uuid: 'step-1',
  step_name: 'Scientific review',
  score: 8.5,
  max_score: 15,
  passing_score_total: 10,
  passing_score_per_criterion: 3,
  below_passing_line: true,
  failures: [
    { criterion: null, score: 8.5, required: 10 },
    { criterion: 'Impact', score: 2, required: 3 },
  ],
};
const above: StepScore = {
  ...below,
  step_uuid: 'step-2',
  step_name: 'Consensus',
  score: 12,
  below_passing_line: false,
  failures: [],
};

describe('StepScore', () => {
  it('writes the score with the most it could be, where known', () => {
    expect(formatStepScore(below)).toBe('8.5 of 15');
    expect(formatStepScore({ score: 4, max_score: null })).toBe('4');
  });

  it('names what is below the line', () => {
    expect(describePassingLineFailures(below)).toBe(
      'Score 8.5, at least 10 to pass; Impact 2, at least 3 to pass',
    );
  });

  it('marks only a score below the line', () => {
    const { rerender } = render(<StepScoreValue score={below} />);
    expect(screen.getByText('Below passing line')).toBeInTheDocument();
    rerender(<StepScoreValue score={above} />);
    expect(screen.queryByText('Below passing line')).toBeNull();
  });

  it('alerts of the steps below their line, and of no other', () => {
    const { container, rerender } = render(
      <PassingLineAlert scores={[above, null, below]} />,
    );
    const alert = screen.getByTestId('passing-line');
    expect(alert).toHaveTextContent('Scientific review: Score 8.5');
    expect(alert).not.toHaveTextContent('Consensus');
    rerender(<PassingLineAlert scores={[above, null]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('writes the threshold score out of its maximum', () => {
    render(
      <ScoreGateAlert
        gate={{ score: 9, max_score: 15, threshold: 10, passes: false } as any}
      />,
    );
    expect(screen.getByTestId('score-gate')).toHaveTextContent(
      'Score 9 of 15 / threshold 10',
    );
  });
});
