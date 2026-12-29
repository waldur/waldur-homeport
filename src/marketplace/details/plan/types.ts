import { PublicOfferingDetails, Offering } from 'waldur-js-client';

import type { Component, PricesData } from 'waldur-marketplace';

export type { Component, PricesData };

export interface PlanDetailsTableProps extends PricesData {
  offering: PublicOfferingDetails | Offering;
  viewMode?: boolean;
  formGroupClassName?: string;
  columnClassName?: string;
  concealBillingInfo?: boolean;
  endDate?: string;
  startDate?: string;
}
