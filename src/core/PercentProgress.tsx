import { FC } from 'react';

import { Progress, type ProgressProps } from 'waldur-ui';

interface PercentProgressProps {
  value: number;
  /** The value that fills the whole bar; defaults to 100. */
  max?: number;
  variant?: ProgressProps['variant'];
  /** Smaller figure with less spacing, for table cells. */
  compact?: boolean;
  /** Accessible name of the bar. */
  label?: string;
}

// A share such as a pool's utilization keeps its one decimal: 0.3% of a
// large pool is not 0%.
const formatShare = (percent: number) =>
  `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;

/** A `Progress` with its share of `max` printed under it, right-aligned. */
export const PercentProgress: FC<PercentProgressProps> = ({
  value,
  max = 100,
  variant,
  compact,
  label,
}) => (
  <Progress
    value={value}
    max={max}
    variant={variant}
    label={label}
    showValue="below"
    formatValue={formatShare}
    className={
      compact
        ? '*:data-[slot=progress-value]:mt-0 *:data-[slot=progress-value]:text-xs'
        : undefined
    }
  />
);
