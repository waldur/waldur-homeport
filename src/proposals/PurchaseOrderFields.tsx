import { ComponentProps, FC } from 'react';

import { PurchaseOrderFields as SharedPurchaseOrderFields } from 'waldur-proposals';

import { PortalRequestPresentation } from './PortalRequestPresentation';

/** The shared component, with this portal's settings. */
export const PurchaseOrderFields: FC<
  ComponentProps<typeof SharedPurchaseOrderFields>
> = (props) => (
  <PortalRequestPresentation>
    <SharedPurchaseOrderFields {...props} />
  </PortalRequestPresentation>
);
