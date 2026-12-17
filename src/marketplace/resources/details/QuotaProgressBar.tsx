import { Progress, type ProgressSize } from 'waldur-ui';

import { getUsageVariant } from './quotaUsage';

export const QuotaProgressBar = ({
  percent,
  size,
  className = undefined,
  label,
}: {
  percent: number;
  size?: ProgressSize;
  className?: string;
  label?: string;
}) => (
  <Progress
    value={percent}
    variant={getUsageVariant(percent)}
    size={size}
    className={className}
    label={label}
  />
);
