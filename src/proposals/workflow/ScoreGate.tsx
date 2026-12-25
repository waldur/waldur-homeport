import { FC } from 'react';
import { StepScoreGate } from 'waldur-js-client';

import { formatScoreNumber } from 'waldur-proposals';
import { AlertItem } from 'waldur-ui';

import { translate } from '@/i18n';

/** The one outcome a step below its score threshold can still take. */
export const OUTCOME_ALLOWED_BELOW_THRESHOLD = 'declined';

/** "Score 2.8 of 5 / threshold 3 (Consensus report)" */
const formatScoreGate = (gate: StepScoreGate): string => {
  const threshold = formatScoreNumber(gate.threshold);
  const hasScore = gate.score !== null && gate.score !== undefined;
  const text =
    hasScore && gate.max_score
      ? translate('Score {score} of {max} / threshold {threshold}', {
          score: formatScoreNumber(gate.score),
          max: formatScoreNumber(gate.max_score),
          threshold,
        })
      : translate('Score {score} / threshold {threshold}', {
          score: hasScore
            ? formatScoreNumber(gate.score)
            : translate('none yet'),
          threshold,
        });
  return gate.source_step_name ? `${text} (${gate.source_step_name})` : text;
};

const belowThresholdReason = () =>
  translate(
    'The proposal scores below the quality threshold: it can only be declined.',
  );

/** The active step's score against its threshold, before anyone decides. */
export const ScoreGateAlert: FC<{
  gate?: StepScoreGate | null;
  className?: string;
}> = ({ gate, className }) =>
  gate?.waived ? (
    <AlertItem
      variant="info"
      type="floating"
      className={className}
      title={translate('No score needed on this evaluation track')}
      body={translate(
        'The track skips every step that scores the proposal, so the minimum score does not apply.',
      )}
      data-testid="score-gate"
    />
  ) : gate ? (
    <AlertItem
      variant={gate.passes ? 'info' : 'warning'}
      type="floating"
      className={className}
      title={formatScoreGate(gate)}
      body={gate.passes ? undefined : belowThresholdReason()}
      data-testid="score-gate"
    />
  ) : null;
