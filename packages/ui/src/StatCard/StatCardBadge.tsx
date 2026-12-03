import { FC, ReactNode } from 'react';

import { Badge, type BadgeVariant } from '../Badge';

/**
 * The badge a StatCard's `badge` slot takes, as the design's metric item
 * draws it: an outline pill beside the value. Say the state in its words,
 * so colour is never the only signal.
 */
export const StatCardBadge: FC<{
  variant: BadgeVariant;
  children: ReactNode;
}> = ({ variant, children }) => (
  <Badge variant={variant} shape="pill" tone="outline">
    {children}
  </Badge>
);
