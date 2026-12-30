import { resourceRequestColumns as sharedResourceRequestColumns } from 'waldur-proposals';

import { pricesConcealed } from '@/proposals/PortalRequestPresentation';

/**
 * The shared columns, without the costs where this portal hides prices. The
 * table goes inside `PortalRequestPresentation`, which the cells read.
 */
export const resourceRequestColumns = (
  options: Parameters<typeof sharedResourceRequestColumns>[0] = {},
) =>
  sharedResourceRequestColumns({
    ...options,
    pricesConcealed: pricesConcealed(),
  });
