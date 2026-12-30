import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { StepScore } from 'waldur-js-client';
import { AlertItem, Badge } from 'waldur-ui';

import { formatScoreNumber } from '../review/reviewScale';

/** "8.5 of 15", or "8.5" where the most it could be is not known. */
export const formatStepScore = (
  score: Pick<StepScore, 'score' | 'max_score'>,
): string =>
  score.max_score === null || score.max_score === undefined
    ? formatScoreNumber(score.score)
    : translate('{score} of {max}', {
        score: formatScoreNumber(score.score),
        max: formatScoreNumber(score.max_score),
      });

/** What is below the line: "Score 8.5, at least 10 to pass; Impact 2, …". */
export const describePassingLineFailures = (
  score: Pick<StepScore, 'failures'>,
): string =>
  score.failures
    .map(({ criterion, score: given, required }) =>
      translate('{name} {score}, at least {required} to pass', {
        name: criterion ?? translate('Score'),
        score: formatScoreNumber(given),
        required: formatScoreNumber(required),
      }),
    )
    .join('; ');

/** A step's score with, below its passing line, the mark saying so. */
export const StepScoreValue: FC<{ score: StepScore }> = ({ score }) => (
  <span className="inline-flex flex-wrap items-center gap-1.5">
    {formatStepScore(score)}
    {score.below_passing_line && (
      <Badge
        variant="danger"
        size="sm"
        shape="pill"
        tone="outline"
        tooltip={describePassingLineFailures(score)}
        data-testid="below-passing-line"
      >
        {translate('Below passing line')}
      </Badge>
    )}
  </span>
);

/**
 * The steps whose passing line the proposal is below, for whoever decides on
 * it. A mark only: nothing is blocked by it.
 */
export const PassingLineAlert: FC<{
  scores: Array<StepScore | null | undefined>;
  className?: string;
}> = ({ scores, className }) => {
  const below = scores.filter((score) => score?.below_passing_line);
  if (!below.length) return null;
  return (
    <AlertItem
      variant="warning"
      type="floating"
      className={className}
      title={translate('Below the passing line')}
      body={
        <>
          {below.map((score) => (
            <p key={score.step_uuid} className="mb-1">
              {score.step_name}: {describePassingLineFailures(score)}.
            </p>
          ))}
          <p className="mb-0">
            {translate('A mark for the call team; it blocks nothing.')}
          </p>
        </>
      }
      data-testid="passing-line"
    />
  );
};
