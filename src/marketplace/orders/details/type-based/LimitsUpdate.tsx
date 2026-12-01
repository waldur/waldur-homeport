import { useMemo } from 'react';

import { HelpIcon, PropertyList, TableCell, TableRow } from 'waldur-ui';

import { formatDate, parseCalendarDate } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { getFormLimitParser } from '@/marketplace/common/registry';
import { useShouldConcealPrices } from '@/marketplace/common/useShouldConcealPrices';
import { PrepaidPriceField } from '@/marketplace/resources/change-limits/PrepaidPriceField';
import {
  applyLimitChangeEstimate,
  getLimitChangeRequirements,
  getRecordedLimitChangeQuote,
  getLimitChangeData,
  getRemainingCalendarMonths,
} from '@/marketplace/resources/change-limits/utils';
import { PriceTooltip } from '@/price/PriceTooltip';
import { renderFieldOrDash } from '@/table/utils';

import { DetailsTable, ValueIndicator } from './DetailsTable';
import {
  CostChangeField,
  DescriptionField,
  ORDER_LIST_PROPS,
  OrderTypeBasedProps,
  RequestCommentField,
  RequestedByField,
} from './OrderCommonFields';

export const LimitsUpdate = ({ order, offering }: OrderTypeBasedProps) => {
  const shouldConcealPrices = useShouldConcealPrices(
    order.project_uuid,
    order.customer_uuid,
  );
  const data = useMemo(() => {
    const plan = offering.plans.find((p) => p.uuid === order.plan_uuid);
    const requirements = getLimitChangeRequirements(
      { limits: (order.attributes as any).old_limits, current_usages: {} },
      offering,
      plan,
    );
    const limitParser = getFormLimitParser(order.offering_type);
    const resourceLimits = limitParser(order.limits);

    if (requirements) {
      const newLimits = resourceLimits;
      if (!plan) {
        return {
          components: [],
          periodTotals: [],
          orderCanBeApproved: true,
          offering,
          newLimits: resourceLimits,
        };
      }
      const { usages, limits: currentLimits } = requirements;
      const state = getLimitChangeData(
        plan,
        offering,
        newLimits,
        currentLimits,
        usages,
        true,
        false,
        order.resource_end_date ?? undefined,
        // Matches the backend's own snapshot window (Order._get_cost_dates:
        // self.start_date or the creation moment) -- this order already
        // exists, so "remaining months" must anchor to when it was created,
        // not to whenever this page happens to be viewed. Otherwise this
        // breakdown drifts away from the (now-frozen) Cost change figure
        // above it the longer the order sits unread.
        order.start_date ?? order.created,
      );
      // What the order charges, as recorded when it was placed.
      // A quote with no lines records no months; count them from when the
      // order was placed. The resource's end date may have moved since, so
      // this is a fallback only: priced lines carry their own months.
      const monthsAtOrder = order.resource_end_date
        ? getRemainingCalendarMonths(
            order.resource_end_date,
            order.start_date ?? order.created,
          )
        : 0;
      const quote = getRecordedLimitChangeQuote(
        order.attributes as any,
        offering.components,
        monthsAtOrder,
      );
      return quote
        ? {
            ...applyLimitChangeEstimate(state, quote, monthsAtOrder),
            quoted: true,
          }
        : state;
    }
    return {
      components: [],
      periodTotals: [],
      orderCanBeApproved: true,
      offering,
      newLimits: resourceLimits,
    };
  }, [order, offering]);

  // Prepaid rows of an order that recorded its quote show what it charges.
  const quotedPrepaid = (chargeMode: string) =>
    'quoted' in data && data.quoted && chargeMode === 'prepaid';
  const isQuoted = (row: (typeof data.components)[0]) =>
    quotedPrepaid(row.chargeMode);

  return (
    <>
      <PropertyList {...ORDER_LIST_PROPS}>
        <RequestedByField order={order} />
        <RequestCommentField order={order} />
        <DescriptionField order={order} offering={offering} />
        <CostChangeField
          order={order}
          shouldConcealPrices={shouldConcealPrices}
          limitChange={data}
        />
      </PropertyList>

      <DetailsTable<(typeof data.components)[0]>
        rows={data.components}
        columns={[
          {
            title: translate('Limit'),
            render: ({ row }) => (
              <>
                {row.name}
                <HelpIcon label={row.type} className="ms-1" />
              </>
            ),
            className: 'whitespace-nowrap',
          },
          {
            title: translate('Old'),
            render: ({ row }) => `${row.limit ?? 0} ${row.measured_unit}`,
          },
          {
            title: translate('New'),
            render: ({ row }) =>
              data.newLimits[row.type] + ' ' + row.measured_unit,
          },
          {
            title: translate('Change'),
            render: ({ row }) => {
              const oldValue = row.limit ?? 0;
              const newValue = data.newLimits[row.type];
              const change = newValue - oldValue;
              const isPositive = change > 0;
              return (
                <ValueIndicator
                  value={`${Math.abs(change)} ${row.measured_unit}`}
                  isPositive={isPositive}
                  isZero={change === 0}
                />
              );
            },
          },
          ...(shouldConcealPrices
            ? []
            : [
                {
                  title: (
                    <>
                      {translate('Old price')}
                      <PriceTooltip />
                    </>
                  ),
                  render: ({ row }) =>
                    isQuoted(row)
                      ? renderFieldOrDash(null)
                      : defaultCurrency(row.price - row.changedPrice) +
                        row.priceSuffix,
                },
                {
                  title: (
                    <>
                      {translate('New price')}
                      <PriceTooltip />
                    </>
                  ),
                  render: ({ row }) =>
                    isQuoted(row)
                      ? renderFieldOrDash(null)
                      : defaultCurrency(row.price) + row.priceSuffix,
                },
                {
                  title: translate('Impact'),
                  render: ({ row }) => {
                    if (isQuoted(row)) {
                      return row.changedLimit === 0 || row.unpriced ? (
                        renderFieldOrDash(null)
                      ) : row.movedEndDate ? (
                        translate('End date moves to {date}', {
                          date: formatDate(parseCalendarDate(row.movedEndDate)),
                        })
                      ) : (
                        <PrepaidPriceField
                          price={row.price}
                          suffix={row.priceSuffix}
                          line={row.estimate}
                        />
                      );
                    }
                    const priceChange = row.changedPrice;
                    const isPositive = priceChange > 0;
                    return (
                      <ValueIndicator
                        value={
                          defaultCurrency(Math.abs(priceChange)) +
                          row.priceSuffix
                        }
                        isPositive={isPositive}
                        isZero={priceChange === 0}
                      />
                    );
                  },
                },
              ]),
        ]}
        totalRow={(columnCount) =>
          shouldConcealPrices || data.periodTotals.length === 0 ? null : (
            <>
              {data.periodTotals.map((row) => (
                <TableRow className="font-semibold" key={row.chargeMode}>
                  <TableCell
                    colSpan={columnCount - 1}
                    className="text-primary text-end"
                  >
                    {quotedPrepaid(row.chargeMode)
                      ? row.label
                      : translate('{label} change', { label: row.label })}
                  </TableCell>
                  <TableCell className="text-primary">
                    {quotedPrepaid(row.chargeMode)
                      ? defaultCurrency(row.total)
                      : defaultCurrency(row.changedTotal, false, true) +
                        row.priceSuffix}
                  </TableCell>
                </TableRow>
              ))}
            </>
          )
        }
      />
    </>
  );
};
