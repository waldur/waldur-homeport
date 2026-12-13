import { createElement, FC } from 'react';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import {
  useConcealOrderFormPrices,
  useOrderFormData,
} from '@/marketplace/deploy/selectors';
import { DASH_ESCAPE_CODE } from '@/table/constants';

import { DeployPageTotalCard } from '../deploy/DeployPageTotalCard';
import { FormStepProps } from '../deploy/types';

import { OrderSubmitButton } from './OrderSubmitButton';
import { OrderSummaryPlanRows } from './plan/OrderSummaryPlanRows';
import {
  getOrderTotals,
  useComponentsDetailPrices,
  useOrderPrices,
} from './plan/utils';
import { OrderSummaryProps } from './types';

export const SummaryTable: FC<OrderSummaryProps> = (props) => {
  const formData = useOrderFormData();
  return (
    <div className={props.onlyDetails ? 'text-sm' : 'mb-6 text-sm'}>
      {props.extraComponent ? createElement(props.extraComponent, props) : null}
      {formData && formData.plan && (
        <OrderSummaryPlanRows
          priceData={props.prices}
          customer={formData.customer}
          hasTotal={props.onlyDetails}
          concealPrices={props.shouldConcealPrices}
        />
      )}
    </div>
  );
};

const OrderCheckout: FC<OrderSummaryProps> = (props) => {
  const detailPrices = useComponentsDetailPrices(props.prices);
  const { periodic } = detailPrices;
  const { monthlyRecurring, total } = getOrderTotals(
    props.prices,
    detailPrices,
  );
  const hasUsage = periodic.usageRows.length > 0;
  const totalLabel = hasUsage
    ? total
      ? translate('{amount} + usage', { amount: defaultCurrency(total) })
      : translate('Billed by usage')
    : defaultCurrency(total || 0);

  return (
    <DeployPageTotalCard
      total={props.shouldConcealPrices ? DASH_ESCAPE_CODE : totalLabel}
      offering={props.offering}
      monthlyRecurringCost={monthlyRecurring}
    >
      <SummaryTable {...props} />
      <OrderSubmitButton />
    </DeployPageTotalCard>
  );
};

export const OrderSummary: FC<{
  offering: FormStepProps['offering'];
  onlyDetails?: boolean;
  [key: string]: any;
}> = (props) => {
  const prices = useOrderPrices(props);
  const shouldConcealPrices = useConcealOrderFormPrices();

  const summaryProps: OrderSummaryProps = {
    ...props,
    prices,
    shouldConcealPrices,
  };

  return props.onlyDetails ? (
    <SummaryTable {...summaryProps} />
  ) : (
    <OrderCheckout {...summaryProps} />
  );
};
