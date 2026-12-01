import { useMemo } from 'react';

import { Badge, HelpIcon, PropertyItem, PropertyList } from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { useShouldConcealPrices } from '@/marketplace/common/useShouldConcealPrices';
import {
  getOfferingPlanLimitPeriod,
  toPlanBilling,
} from '@/marketplace/details/plan/billingMode';
import { PlanBillingModeBadge } from '@/marketplace/details/plan/PlanBillingModeBadge';
import { getPlanSwitchData } from '@/marketplace/resources/change-plan/utils';
import { ChangesAmountBadge } from '@/marketplace/service-providers/dashboard/ChangesAmountBadge';

import { getPlanUnitAbbr } from '../../utils';

import { DetailsTable } from './DetailsTable';
import {
  CostChangeField,
  ORDER_LIST_PROPS,
  OrderTypeBasedProps,
  RequestCommentField,
  RequestedByField,
  StartDateField,
} from './OrderCommonFields';

export const SwitchPlan = ({ order, offering }: OrderTypeBasedProps) => {
  const shouldConcealPrices = useShouldConcealPrices(
    order.project_uuid,
    order.customer_uuid,
  );
  const data = useMemo(
    () => getPlanSwitchData(order, offering),
    [order, offering],
  );

  return (
    <>
      <PropertyList {...ORDER_LIST_PROPS}>
        <RequestedByField order={order} />
        <RequestCommentField order={order} />
        <StartDateField order={order} />
        <PropertyItem
          label={translate('Plan old')}
          value={
            <span className="inline-flex items-center gap-1.5">
              <Badge variant="neutral" shape="pill" tone="outline">
                {order.old_plan_name}
              </Badge>
              <PlanBillingModeBadge
                mode={toPlanBilling(order.old_plan_billing_mode)}
                limitPeriod={getOfferingPlanLimitPeriod(
                  offering,
                  order.old_plan_uuid,
                )}
              />
            </span>
          }
        />
        <PropertyItem
          label={translate('Plan new')}
          value={
            <span className="inline-flex items-center gap-1.5">
              <Badge variant="moss" shape="pill" tone="outline">
                {order.new_plan_name}
              </Badge>
              <PlanBillingModeBadge
                mode={toPlanBilling(order.new_plan_billing_mode)}
                limitPeriod={getOfferingPlanLimitPeriod(
                  offering,
                  order.plan_uuid,
                )}
              />
            </span>
          }
        />
        <CostChangeField
          order={order}
          shouldConcealPrices={shouldConcealPrices}
        />
      </PropertyList>

      <DetailsTable<(typeof data.components)[0]>
        rows={data.components}
        columns={[
          {
            title: translate('Component'),
            render: ({ row }) => (
              <>
                {row.name}
                <HelpIcon label={row.type} className="ms-1" />
              </>
            ),
            className: 'whitespace-nowrap',
          },
          {
            title: translate('Limit'),
            render: ({ row }) =>
              row.oldBillingType === 'limit' || row.newBillingType === 'limit'
                ? `${row.limit ?? 0} ${row.measured_unit}`
                : translate('Not limited'),
          },
          ...(shouldConcealPrices
            ? []
            : [
                {
                  title: translate('Old price'),
                  render: ({ row }) =>
                    row.oldBillingType === 'usage'
                      ? translate('Usage-based · {price} per {unit}', {
                          price: defaultCurrency(row.oldPrice),
                          unit: row.oldMeasuredUnit,
                        })
                      : defaultCurrency(row.oldSubTotal),
                },
                {
                  title: translate('New price'),
                  render: ({ row }) =>
                    row.newBillingType === 'usage'
                      ? translate('Usage-based · {price} per {unit}', {
                          price: defaultCurrency(row.newPrice),
                          unit: row.newMeasuredUnit,
                        })
                      : defaultCurrency(row.newSubTotal),
                },
                {
                  title: translate('Difference price'),
                  render: ({ row }) =>
                    !row.bothLimit ? (
                      <>&mdash;</>
                    ) : (
                      <>
                        <span className="me-2.5">
                          {defaultCurrency(row.changedSubTotal)}
                        </span>
                        <ChangesAmountBadge
                          changes={row.changedSubTotalPrc}
                          showSign
                          asBadge
                          badgeSm
                          reverseColor
                          fractionDigits={0}
                        />
                      </>
                    ),
                },
              ]),
        ]}
        totalRow={(columnCount) =>
          shouldConcealPrices ? null : (
            <>
              <tr className="font-semibold">
                <td colSpan={columnCount - 1} className="text-primary text-end">
                  {translate('Total cost')}
                </td>
                <td className="text-primary">
                  {defaultCurrency(data.changedTotalPeriods[0], false, true)}
                  {getPlanUnitAbbr(order.plan_unit)}
                </td>
              </tr>
              {data.hasUsageSide && (
                <tr>
                  <td colSpan={columnCount} className="text-quaternary text-xs">
                    {translate(
                      'Usage-based components are billed on consumption and are not included in the total.',
                    )}
                  </td>
                </tr>
              )}
            </>
          )
        }
      />
    </>
  );
};
