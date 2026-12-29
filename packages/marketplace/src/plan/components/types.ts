import { ComponentType, ReactNode } from 'react';
import { PublicOfferingDetails, Offering } from 'waldur-js-client';

import { PricesData } from '../types';

export interface PlanDetailsTableProps extends PricesData {
  offering: PublicOfferingDetails | Offering;
  viewMode?: boolean;
  /** Render the limit quantities without inputs; see ControlRows. */
  readOnlyLimits?: boolean;
  concealBillingInfo?: boolean;
  extraTabs?: Array<{
    title: ReactNode;
    eventKey: string;
    component: ComponentType;
  }>;
}
