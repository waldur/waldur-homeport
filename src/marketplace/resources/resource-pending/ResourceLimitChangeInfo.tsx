import { useMemo } from 'react';
import { Offering, Resource } from 'waldur-js-client';

import {
  Card,
  CardContent,
  HelpIcon,
  PropertyItem,
  PropertyList,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from 'waldur-ui';

import { formatDate, parseCalendarDate } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { getFormLimitParser } from '@/marketplace/common/registry';
import { useShouldConcealPrices } from '@/marketplace/common/useShouldConcealPrices';
import { OrderDetailsQuickBody } from '@/marketplace/orders/details/OrderDetailsQuickBody';
import { OrderStateField } from '@/marketplace/orders/details/OrderStateField';
import { ChangesAmountBadge } from '@/marketplace/service-providers/dashboard/ChangesAmountBadge';
import { PriceTooltip } from '@/price/PriceTooltip';
import { propVal } from '@/property/propertyFields';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { useUser } from '@/workspace/hooks';

import { ChangedLimitField } from '../change-limits/ChangedLimitField';
import {
  applyLimitChangeEstimate,
  getLimitChangeData,
  getLimitChangeRequirements,
  getOneTimeLimitChangeCost,
  getRecordedLimitChangeQuote,
  getRemainingCalendarMonths,
  isQuotedLimitChangeOrder,
} from '../change-limits/utils';

import { CostEstimatedChangeView } from './CostEstimatedChangeView';

export const ResourceLimitChangeInfo = ({
  resource,
  offering,
}: {
  resource: Resource;
  offering: Offering;
}) => {
  const user = useUser();
  const order = resource.order_in_progress;

  const userIsRequestor = user.username === order.created_by_username;
  const quoted = isQuotedLimitChangeOrder(order);
  // The same rule as the order details page: no prices for users whose
  // organization hides billing info, or while prices are concealed.
  const shouldConcealPrices = useShouldConcealPrices(
    order.project_uuid,
    order.customer_uuid,
  );

  const orderPlan = useMemo(
    () =>
      offering.plans.find(
        (p) => p.uuid === resource.order_in_progress?.plan_uuid,
      ),
    [offering.plans, resource.order_in_progress?.plan_uuid],
  );
  const requirements = useMemo(
    () => getLimitChangeRequirements(resource, offering, orderPlan),
    [resource, offering, orderPlan],
  );
  const limitParser = useMemo(
    () => getFormLimitParser(offering.type),
    [offering.type],
  );

  const parsedNewLimits = useMemo(
    () => limitParser(resource.order_in_progress?.limits),
    [limitParser, resource.order_in_progress?.limits],
  );

  const data = useMemo(() => {
    if (requirements) {
      const newLimits = parsedNewLimits;
      const plan = orderPlan;
      const { usages, limits: currentLimits } = requirements;
      const state = getLimitChangeData(
        plan,
        offering,
        newLimits,
        currentLimits,
        usages,
        true,
        false,
        resource.end_date,
        // Count the remaining months from when the order was placed, as the
        // order page does, so the figure doesn't shrink while it is pending.
        order.start_date ?? order.created,
      );
      // What the order charges, as recorded when it was placed.
      const monthsAtOrder = resource.end_date
        ? getRemainingCalendarMonths(
            resource.end_date,
            order.start_date ?? order.created,
          )
        : 0;
      const quote = getRecordedLimitChangeQuote(
        order.attributes as Record<string, any>,
        offering.components ?? [],
        monthsAtOrder,
      );
      return quote
        ? applyLimitChangeEstimate(state, quote, monthsAtOrder)
        : state;
    }
    return {
      components: [],
      periodTotals: [],
      orderCanBeApproved: true,
      offering,
    };
  }, [requirements, resource, offering, order, parsedNewLimits, orderPlan]);

  // A change to a one-time limit is charged once, not per plan unit. A
  // renewal's estimates price the renewal itself, so their difference is not
  // the cost of the limit change: leave it as it was.
  const isRenewal =
    (order.attributes as Record<string, any> | undefined)?.action === 'renew';
  const oneTimeChange =
    quoted || isRenewal
      ? undefined
      : getOneTimeLimitChangeCost(
          data,
          Number(order.new_cost_estimate) - Number(order.old_cost_estimate),
        );

  return (
    <>
      <PropertyList variant="summary" space={1.5}>
        <PropertyItem
          label={translate('Requestor')}
          value={propVal.user({
            full_name: order.created_by_full_name,
            username: order.created_by_username,
          })}
        />
        <PropertyItem
          label={translate('Requested at')}
          value={propVal.date(order.created)}
        />
        <OrderDetailsQuickBody order={order} space={1.5} />
        {userIsRequestor && (
          <PropertyItem
            label={translate('Status')}
            value={
              <OrderStateField order={order} shape="pill" tone="outline" />
            }
          />
        )}
      </PropertyList>

      {userIsRequestor &&
        (order.state === 'pending-consumer' ? (
          <p className="text-quaternary my-5">
            {translate(
              'Your request has been submitted and is awaiting organization approval.',
            )}
          </p>
        ) : order.state === 'pending-provider' ? (
          <p className="text-quaternary my-5">
            {translate(
              'Your request has been submitted and is awaiting provider approval.',
            )}
          </p>
        ) : null)}

      <Card variant="table" bordered className="mt-5 mb-5">
        <CardContent className="p-0">
          <Table className="align-middle">
            <TableHeader>
              <TableRow className="align-middle">
                <TableHead>{translate('Resource type')}</TableHead>
                <TableHead>{translate('Current limit')}</TableHead>
                <TableHead>{translate('Requested limit')}</TableHead>
                <TableHead>{translate('Change')}</TableHead>
                {!shouldConcealPrices && (
                  <TableHead className="sm:w-2/12 [&_svg]:-mt-0.75">
                    {translate('Impact')}
                    <PriceTooltip />
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.components.map((component, index) => (
                <TableRow key={index}>
                  <TableCell className="whitespace-nowrap [&_svg]:-mt-0.75">
                    {component.name}
                    <HelpIcon label={component.type} className="ms-1" />
                  </TableCell>
                  <TableCell>
                    {component.limit ?? 0} {component.measured_unit}
                  </TableCell>
                  {component.changedLimit ? (
                    <TableCell>
                      {parsedNewLimits?.[component.type]}{' '}
                      {component.measured_unit}
                    </TableCell>
                  ) : (
                    <TableCell>{DASH_ESCAPE_CODE}</TableCell>
                  )}
                  <TableCell>
                    {component.changedLimit ? (
                      <ChangedLimitField
                        changedLimit={component.changedLimit}
                        unit={component.measured_unit}
                      />
                    ) : (
                      DASH_ESCAPE_CODE
                    )}
                  </TableCell>
                  {!shouldConcealPrices && (
                    <TableCell>
                      {!component.changedLimit || component.unpriced ? (
                        DASH_ESCAPE_CODE
                      ) : quoted && component.chargeMode === 'prepaid' ? (
                        component.movedEndDate ? (
                          translate('End date moves to {date}', {
                            date: formatDate(
                              parseCalendarDate(component.movedEndDate),
                            ),
                          })
                        ) : (
                          <>
                            <ChangesAmountBadge
                              changes={component.price}
                              asPrice
                              unit={null}
                              badgeSm
                              showSign
                              reverseColor
                            />
                            <span className="text-quaternary ms-1">
                              {component.priceSuffix}
                            </span>
                          </>
                        )
                      ) : (
                        <>
                          <ChangesAmountBadge
                            changes={component.changedPrice}
                            asPrice
                            unit={null}
                            badgeSm
                            showSign
                            reverseColor
                          />
                          {component.priceSuffix && (
                            <span className="text-quaternary ms-1">
                              {component.priceSuffix}
                            </span>
                          )}
                        </>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {!shouldConcealPrices &&
                data.periodTotals.map((row) => (
                  <TableRow className="font-semibold" key={row.chargeMode}>
                    <TableCell colSpan={4}>
                      <span className="text-primary">
                        {quoted && row.chargeMode === 'prepaid'
                          ? row.label
                          : `${translate('Estimated impact')} (${row.label})`}
                      </span>
                    </TableCell>
                    <TableCell className="text-primary">
                      {quoted && row.chargeMode === 'prepaid'
                        ? defaultCurrency(row.total)
                        : defaultCurrency(row.changedTotal, false, true) +
                          row.priceSuffix}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {!shouldConcealPrices && (
        <CostEstimatedChangeView
          order={order}
          chargeOnly={quoted}
          change={oneTimeChange}
          message={
            quoted
              ? translate('Cost of this change')
              : oneTimeChange !== undefined
                ? translate('Cost change')
                : order.plan_unit === 'hour'
                  ? translate('New estimated hourly fee')
                  : order.plan_unit === 'day'
                    ? translate('New estimated daily fee')
                    : order.plan_unit === 'half_month'
                      ? translate('New estimated half month fee')
                      : order.plan_unit === 'month'
                        ? translate('New estimated monthly fee')
                        : order.plan_unit === 'quarter'
                          ? translate('New estimated quarterly fee')
                          : translate('New estimated {period} fee', {
                              period: order.plan_unit,
                            })
          }
        />
      )}
    </>
  );
};
