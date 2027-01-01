import { isOrderStartDateRequired as isRequired } from 'waldur-marketplace';

import { ENV } from '@/core/config';

export { useOrderStartDateBounds } from 'waldur-marketplace';

/** Whether this offering's orders need a start date on this portal. */
export const isOrderStartDateRequired = (
  offering?: Parameters<typeof isRequired>[0],
): boolean =>
  isRequired(
    offering,
    Boolean(ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE),
  );
