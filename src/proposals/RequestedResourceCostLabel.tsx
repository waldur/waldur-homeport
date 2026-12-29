import { ComponentProps, FC } from 'react';

import { RequestedResourceCostLabel as SharedRequestedResourceCostLabel } from 'waldur-proposals';

import { PortalRequestPresentation } from './PortalRequestPresentation';

export { pricesConcealed } from './PortalRequestPresentation';

/** The shared component, with this portal's settings. */
export const RequestedResourceCostLabel: FC<
  ComponentProps<typeof SharedRequestedResourceCostLabel>
> = (props) => (
  <PortalRequestPresentation>
    <SharedRequestedResourceCostLabel {...props} />
  </PortalRequestPresentation>
);
