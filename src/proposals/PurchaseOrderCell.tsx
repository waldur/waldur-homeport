import { ComponentProps, FC } from 'react';

import { PurchaseOrderCell as SharedPurchaseOrderCell } from 'waldur-proposals';

import { PortalRequestPresentation } from './PortalRequestPresentation';

/** The shared component, with this portal's settings. */
export const PurchaseOrderCell: FC<
  ComponentProps<typeof SharedPurchaseOrderCell>
> = (props) => (
  <PortalRequestPresentation>
    <SharedPurchaseOrderCell {...props} />
  </PortalRequestPresentation>
);
