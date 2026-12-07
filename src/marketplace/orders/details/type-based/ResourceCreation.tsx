import { PropertyItem, PropertyList } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { useShouldConcealPrices } from '@/marketplace/common/useShouldConcealPrices';
import { PricesData } from '@/marketplace/details/plan/types';
import { useOrderPrices } from '@/marketplace/details/plan/utils';
import { getReleaseOf } from '@/marketplace/releases/utils';

import { OrderFieldEditButton } from '../OrderFieldEditButton';

import { ComponentsSection, useGroupedComponents } from './ComponentsSection';
import {
  ORDER_LIST_PROPS,
  OrderTypeBasedProps,
  RequestCommentField,
  RequestedByField,
} from './OrderCommonFields';
import { getOrderReleaseLabel } from './ReleaseChange';

const PureResourceCreation = ({
  order,
  offering,
  editable,
  components,
}: OrderTypeBasedProps & PricesData) => {
  const shouldConcealPrices = useShouldConcealPrices(
    order.project_uuid,
    order.customer_uuid,
  );
  const {
    usageRows,
    initialRows,
    prepaidRows,
    switchRows,
    totalLimitedRows,
    hasPeriodicRows,
    periodicComponents,
  } = useGroupedComponents(components);

  return (
    <>
      <PropertyList {...ORDER_LIST_PROPS}>
        <RequestedByField order={order} />
        <RequestCommentField order={order} />
        <PropertyItem
          label={translate('Start date')}
          value={
            <>
              {order.start_date
                ? formatDate(order.start_date)
                : translate('Not set')}
              {editable && (
                <OrderFieldEditButton
                  order={order}
                  offering={offering}
                  name="start_date"
                />
              )}
            </>
          }
        />
        {getReleaseOf(order.attributes) ? (
          <PropertyItem
            label={getOrderReleaseLabel({ order, offering })}
            value={getReleaseOf(order.attributes)}
          />
        ) : null}
      </PropertyList>

      {hasPeriodicRows && (
        <ComponentsSection
          title={translate('Periodic cost components')}
          components={periodicComponents}
          showQuantity
          hidePrices={shouldConcealPrices}
        />
      )}

      {usageRows.length > 0 && (
        <ComponentsSection
          title={
            hasPeriodicRows
              ? translate(
                  'Additionally service provider can charge for usage of the following components',
                )
              : translate(
                  'Service provider can charge for usage of the following components',
                )
          }
          components={usageRows}
          hidePrices={shouldConcealPrices}
        />
      )}

      {totalLimitedRows.length > 0 && (
        <ComponentsSection
          title={translate(
            'Fee applied according to the maximum value reported by service provider over the whole active state of resource.',
          )}
          components={totalLimitedRows}
          showQuantity
          hidePrices={shouldConcealPrices}
        />
      )}

      {initialRows.length > 0 && (
        <ComponentsSection
          title={translate('A one-time fee applied on activation.')}
          components={initialRows}
          hidePrices={shouldConcealPrices}
        />
      )}

      {prepaidRows.length > 0 && (
        <ComponentsSection
          title={translate(
            'Prepaid fee applied on activation based on ordered quantity and duration.',
          )}
          components={prepaidRows}
          showQuantity
          hidePrices={shouldConcealPrices}
        />
      )}

      {switchRows.length > 0 && (
        <ComponentsSection
          title={translate('Fee applied each time this plan is activated.')}
          components={switchRows}
          hidePrices={shouldConcealPrices}
        />
      )}
    </>
  );
};

export const ResourceCreation = (props: OrderTypeBasedProps) => {
  const prices = useOrderPrices({
    ...props,
    offering: props.offering!,
    viewMode: true,
    type: 'new',
  });
  return <PureResourceCreation {...props} {...prices} />;
};
