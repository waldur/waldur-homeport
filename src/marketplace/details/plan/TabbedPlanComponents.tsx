import {
  TabbedPlanComponents as SharedTabbedPlanComponents,
  type TabbedPlanComponentsProps,
} from 'waldur-marketplace';

import { ENV } from '@/core/config';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { isAccountingMode } from '@/invoices/accountingMode';

import { OrderStartDateRow } from './OrderStartDateRow';

/** The shared plan amounts, with what the deployment's settings decide. */
export const TabbedPlanComponents = ({
  concealBillingInfo,
  ...props
}: Omit<
  TabbedPlanComponentsProps,
  'currency' | 'vatExcluded' | 'startDateRow'
>) => (
  <SharedTabbedPlanComponents
    {...props}
    currency={ENV.plugins.WALDUR_CORE.CURRENCY_NAME}
    vatExcluded={isAccountingMode()}
    concealBillingInfo={
      isFeatureVisible(MarketplaceFeatures.conceal_prices) || concealBillingInfo
    }
    startDateRow={<OrderStartDateRow offering={props.offering} />}
  />
);
