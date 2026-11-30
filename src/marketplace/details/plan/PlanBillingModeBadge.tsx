import { FC } from 'react';

import { Badge } from 'waldur-ui';

import {
  getPlanBillingModeLabel,
  PlanBilling,
  PlanLimitPeriod,
} from './billingMode';

const VARIANTS: Record<
  PlanBilling,
  'blue' | 'teal' | 'purple' | 'orange' | 'secondary'
> = {
  limit: 'blue',
  usage: 'teal',
  prepaid: 'purple',
  mixed: 'orange',
  fixed: 'secondary',
};

export const PlanBillingModeBadge: FC<{
  mode: PlanBilling | null | undefined;
  /** For a limit-based plan, the period it bills its limits for. */
  limitPeriod?: PlanLimitPeriod;
  size?: 'sm' | 'lg';
  className?: string;
}> = ({ mode, limitPeriod, size, className }) =>
  mode ? (
    <Badge
      variant={VARIANTS[mode]}
      size={size}
      shape="pill"
      tone="outline"
      className={className}
    >
      {getPlanBillingModeLabel(mode, limitPeriod)}
    </Badge>
  ) : null;
