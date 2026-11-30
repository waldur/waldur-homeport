import { ArrowRightIcon } from '@phosphor-icons/react';
import { Offering, Resource } from 'waldur-js-client';

import { Badge, PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { useShouldConcealPrices } from '@/marketplace/common/useShouldConcealPrices';
import {
  getOfferingPlanLimitPeriod,
  toPlanBilling,
} from '@/marketplace/details/plan/billingMode';
import { PlanBillingModeBadge } from '@/marketplace/details/plan/PlanBillingModeBadge';
import { OrderDetailsQuickBody } from '@/marketplace/orders/details/OrderDetailsQuickBody';
import { propVal } from '@/property/propertyFields';

import { CostEstimatedChangeView } from './CostEstimatedChangeView';

export const ResourcePlanChangeInfo = ({
  resource,
  offering,
}: {
  resource: Resource;
  /** To name the period a limit plan bills for. */
  offering?: Offering;
}) => {
  const order = resource.order_in_progress;
  // The same rule as the order details page: no fees for users whose
  // organization hides billing info, or while prices are concealed.
  const shouldConcealPrices = useShouldConcealPrices(
    order.project_uuid,
    order.customer_uuid,
  );

  return (
    <>
      <PropertyList variant="summary" space={1.5}>
        <PropertyItem
          label={translate('Created by')}
          value={propVal.user({
            full_name: order.created_by_full_name,
            username: order.created_by_username,
          })}
        />
        <PropertyItem
          label={translate('Created at')}
          value={propVal.date(order.created)}
        />
        <OrderDetailsQuickBody order={order} space={1.5} />
        <PropertyItem
          label={translate('Plan change')}
          valueClass="flex items-center gap-1.5"
          value={
            <>
              <Badge variant="blue" shape="pill" tone="outline">
                {order.old_plan_name}
              </Badge>
              <PlanBillingModeBadge
                mode={toPlanBilling(order.old_plan_billing_mode)}
                limitPeriod={getOfferingPlanLimitPeriod(
                  offering,
                  order.old_plan_uuid,
                )}
              />
              <ArrowRightIcon weight="bold" />
              <Badge variant="warning" shape="pill" tone="outline">
                {order.new_plan_name}
              </Badge>
              <PlanBillingModeBadge
                mode={toPlanBilling(order.new_plan_billing_mode)}
                limitPeriod={getOfferingPlanLimitPeriod(
                  offering,
                  order.plan_uuid,
                )}
              />
            </>
          }
        />
      </PropertyList>

      {order.new_plan_billing_mode === 'usage' ? (
        <p className="text-quaternary my-5">
          {translate(
            'The new plan is billed by usage: the current plan is charged for its current billing period and consumption is invoiced from the switch. Quotas are unchanged by a plan switch.',
          )}
        </p>
      ) : shouldConcealPrices ? null : (
        <p className="text-quaternary my-5">
          {translate(
            'Estimated cost impact depends on pricing model of the new plan',
          )}
        </p>
      )}

      {order.new_plan_billing_mode === 'usage' || shouldConcealPrices ? null : (
        <CostEstimatedChangeView
          order={order}
          message={
            order.plan_unit === 'hour'
              ? translate('New hourly plan fee')
              : order.plan_unit === 'day'
                ? translate('New daily plan fee')
                : order.plan_unit === 'half_month'
                  ? translate('New half month plan fee')
                  : order.plan_unit === 'month'
                    ? translate('New monthly plan fee')
                    : order.plan_unit === 'quarter'
                      ? translate('New quarterly plan fee')
                      : translate('New {period} plan fee', {
                          period: order.plan_unit,
                        })
          }
        />
      )}
    </>
  );
};
