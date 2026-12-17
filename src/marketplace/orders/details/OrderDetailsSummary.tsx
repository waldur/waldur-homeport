import { FC } from 'react';
import { OrderDetails, PublicOfferingDetails } from 'waldur-js-client';

import { useShouldConcealPrices } from '@/marketplace/common/useShouldConcealPrices';
import { SummaryTable } from '@/marketplace/details/OrderSummary';
import { useOrderPrices } from '@/marketplace/details/plan/utils';

export const OrderDetailsSummary: FC<{
  offering: PublicOfferingDetails;
  order: Pick<OrderDetails, 'project_uuid' | 'customer_uuid'>;
  [key: string]: any;
}> = ({ order, ...props }) => {
  const prices = useOrderPrices(props);

  const shouldConcealPrices = useShouldConcealPrices(
    order.project_uuid,
    order.customer_uuid,
  );

  return (
    <SummaryTable
      prices={prices}
      shouldConcealPrices={shouldConcealPrices}
      {...props}
    />
  );
};
