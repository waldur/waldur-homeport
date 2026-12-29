import { ComponentType, LazyExoticComponent } from 'react';
import {
  Project,
  Customer,
  ProviderPlanDetails as Plan,
  Offering,
} from 'waldur-js-client';

import type { LimitParser, Limits } from 'waldur-marketplace';

import { CheckoutSummaryProps } from '../deploy/types';
import { OfferingEditPanelProps } from '../offerings/update/integration/types';
import { AttributesType, OrderDetailsProps } from '../types';

import { SpendingLimitFormValues } from './spendingLimits';

export type { LimitParser, Limits };

export interface OfferingConfiguration<
  AttributesType = any,
  RequestPayloadType = any,
> {
  type: string;
  orderFormComponent?: LazyExoticComponent<
    ComponentType<OrderFormComponentProps>
  >;
  userManagementSection?: LazyExoticComponent<
    ComponentType<OfferingEditPanelProps>
  >;
  provisioningConfigSection?: LazyExoticComponent<
    ComponentType<OfferingEditPanelProps>
  >;
  credentialsSection?: LazyExoticComponent<
    ComponentType<OfferingEditPanelProps>
  >;
  detailsComponent?: LazyExoticComponent<ComponentType<OrderDetailsProps>>;
  checkoutSummaryComponent?: LazyExoticComponent<
    ComponentType<CheckoutSummaryProps>
  >;
  serializer?: (
    attributes: AttributesType,
    offering: Offering,
  ) => RequestPayloadType;
  pluginOptionsSerializer?: (formData) => any;
  secretOptionsSerializer?: (formData) => any;
  label: string;
  disableOfferingCreation?: boolean;
  schedulable?: boolean;
}
export interface DeployFormData {
  project?: Pick<Project, 'uuid' | 'name' | 'start_date' | 'end_date' | 'url'>;
  customer?: Pick<
    Customer,
    | 'uuid'
    | 'name'
    | 'url'
    | 'payment_profiles'
    | 'display_billing_info_in_projects'
  >;
  offering?;
  attributes?: AttributesType;
  limits?: Limits;
  plan?: Plan;
  start_date?: string;
  attachment?: any;
  /** Spending limits on usage-based components, see `spendingLimits.ts`. */
  spending_limits?: SpendingLimitFormValues;
}

export interface OrderFormComponentProps {
  offering: Offering;
  selectedOffering: Offering;
}
