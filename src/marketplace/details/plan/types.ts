import { ComponentType, ReactNode } from 'react';
import { Customer, PublicOfferingDetails, Offering } from 'waldur-js-client';

import type { Component, PlanPeriod, PricesData } from 'waldur-marketplace';

export type { Component, PlanPeriod, PricesData };

export interface PlanDetailsTableProps extends PricesData {
  offering: PublicOfferingDetails | Offering;
  viewMode?: boolean;
  /** Render the limit quantities without inputs; see ControlRows. */
  readOnlyLimits?: boolean;
  formGroupClassName?: string;
  columnClassName?: string;
  customer?: Pick<Customer, 'url'>;
  concealBillingInfo?: boolean;
  endDate?: string;
  startDate?: string;
  extraTabs?: Array<{
    title: ReactNode;
    eventKey: string;
    component: ComponentType;
  }>;
}
