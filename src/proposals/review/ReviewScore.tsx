import { FC } from 'react';

import { RateStars } from '@/proposals/proposal/create-review/RateStars';

import {
  DEFAULT_REVIEW_SCALE,
  formatScore,
  ReviewScale,
  showsAsStars,
} from './reviewScale';

interface ReviewScoreProps {
  value: number | string | null | undefined;
  scale?: ReviewScale;
  size?: number;
  /** Writes the score beside its stars as well, such as (4/5). */
  withNumber?: boolean;
}

/**
 * A review score on its scale: stars where the scale reads as stars, else the
 * score written out. Nothing while the review is unrated.
 */
export const ReviewScore: FC<ReviewScoreProps> = ({
  value,
  scale = DEFAULT_REVIEW_SCALE,
  size,
  withNumber,
}) => {
  if (value === null || value === undefined || value === '') return null;
  if (!showsAsStars(scale)) {
    return <span>{formatScore(value, scale)}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <RateStars
        value={value}
        count={scale.max}
        size={size}
        isHalf={scale.step !== 1}
      />
      {withNumber && (
        <span className="text-quaternary">({formatScore(value, scale)})</span>
      )}
    </span>
  );
};
