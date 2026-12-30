import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { Badge } from './Badge';

/**
 * The class of a disabled step's row, the same in every steps table. It has
 * no style of its own: the "Disabled" badge beside the name says it in words.
 */
export const DISABLED_STEP_ROW_CLASS = 'step-row--disabled';

/** Beside a disabled step's name, in every steps table. */
export const DisabledStepBadge: FC = () => (
  <Badge variant="neutral" size="sm" shape="pill" tone="outline">
    {translate('Disabled')}
  </Badge>
);
