import { DateTime } from 'luxon';
import { FunctionComponent, useMemo } from 'react';
import { Offering, OrderDetails, OfferingComponent } from 'waldur-js-client';

import { formatTime } from '@/core/dateUtils';
import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { getReleaseChange } from '@/marketplace/releases/utils';
import { isQuotedLimitChangeOrder } from '@/marketplace/resources/change-limits/utils';

interface OrderSummaryProps {
  order: OrderDetails;
  offering: Offering;
}

type ComponentMap = Record<string, OfferingComponent>;

type Limits = Record<string, number>;

interface Context {
  order: Pick<
    OrderDetails,
    | 'attributes'
    | 'limits'
    | 'resource_name'
    | 'old_plan_name'
    | 'new_plan_name'
    | 'old_cost_estimate'
    | 'new_cost_estimate'
  > &
    Partial<
      Pick<
        OrderDetails,
        | 'old_plan_billing_mode'
        | 'new_plan_billing_mode'
        | 'order_subtype'
        | 'attributes'
      >
    >;

  user: string;
  approved?: string;
  components: OfferingComponent[];
}

const getCreateSummary = (ctx: Context): string => {
  const msg = translate(
    '{user} has requested provisioning of "{resource_name}" with plan "{plan_name}".',
    {
      user: ctx.user,
      resource_name: ctx.order.attributes['name'],
      plan_name: ctx.order.new_plan_name || 'Default',
    },
  );
  if (ctx.approved) {
    return msg + ' ' + ctx.approved;
  } else {
    return msg;
  }
};

const formatComponent = (
  limits: Limits,
  componentMap: ComponentMap,
  key: string,
) =>
  [
    `${key.toLocaleUpperCase()}:`,
    limits[key] / (componentMap[key]?.factor || 1),
    componentMap[key]?.measured_unit,
  ]
    .filter((x) => x)
    .join(' ');

const formatLimits = (limits: Limits, componentMap: ComponentMap) =>
  Object.keys(limits)
    .sort()
    .map((key) => formatComponent(limits, componentMap, key))
    .join(', ');

const getComponentMap = (components: OfferingComponent[]): ComponentMap => {
  const result: ComponentMap = {};
  for (const c of components) {
    result[c.type] = c;
  }
  return result;
};

export const getUpdateSummary = (ctx: Context) => {
  let msg;
  const componentMap = getComponentMap(ctx.components);
  // A release change costs nothing and changes neither plan nor limits.
  if (ctx.order.order_subtype === 'release_change') {
    msg = translate(
      '{user} has requested moving "{resource_name}" from release {old_release} to {new_release}.',
      {
        user: ctx.user,
        resource_name: ctx.order.resource_name,
        old_release: getReleaseChange(ctx.order.attributes).from || '-',
        new_release: getReleaseChange(ctx.order.attributes).to,
      },
    );
    return ctx.approved ? msg + ' ' + ctx.approved : msg;
  }
  if (typeof ctx.order.attributes['old_limits'] === 'object') {
    msg = translate(
      '{user} has requested changing of limits from "{old_limits}" to "{new_limits}".',
      {
        user: ctx.user,
        old_limits: formatLimits(
          (ctx.order.attributes as any)['old_limits'],
          componentMap,
        ),
        new_limits: formatLimits(ctx.order.limits, componentMap),
      },
    );
  } else {
    msg = translate(
      '{user} has requested changing of plan from "{old_plan}" to "{new_plan}".',
      {
        user: ctx.user,
        old_plan: ctx.order.old_plan_name || 'Default',
        new_plan: ctx.order.new_plan_name,
      },
    );
  }
  if (ctx.approved) {
    return msg + ' ' + ctx.approved;
  } else if (ctx.order.new_plan_billing_mode === 'usage') {
    const usageMessage =
      ctx.order.old_plan_billing_mode === 'usage'
        ? translate(
            'Both plans are billed by usage; the rates change on the day of the switch. VAT is not included.',
          )
        : translate(
            'The new plan is billed by usage; the fee of {old_estimate} is charged for the current billing period only. VAT is not included.',
            {
              old_estimate: defaultCurrency(ctx.order.old_cost_estimate || 0),
            },
          );
    return msg + ' ' + usageMessage;
  } else if (isQuotedLimitChangeOrder(ctx.order)) {
    // A prepaid limit change is charged, or credited, once for the rest of
    // the term.
    const cost = Number(ctx.order.new_cost_estimate || 0);
    return (
      msg +
      ' ' +
      (cost < 0
        ? translate(
            'This change is credited {amount} for the rest of the term. VAT is not included.',
            { amount: defaultCurrency(Math.abs(cost)) },
          )
        : translate(
            'This change costs {amount} for the rest of the term. VAT is not included.',
            { amount: defaultCurrency(cost) },
          ))
    );
  } else {
    const EstimatedMessage = translate(
      'Estimated monthly fee will change from {old_estimate} to {new_estimate}. VAT is not included.',
      {
        old_estimate: defaultCurrency(ctx.order.old_cost_estimate || 0),
        new_estimate: defaultCurrency(ctx.order.new_cost_estimate || 0),
      },
    );
    return msg + ' ' + EstimatedMessage;
  }
};

const getTerminateSummary = (ctx: Context) => {
  const msg = translate(
    '{user} has requested termination of {resource_name} with active plan "{plan_name}".',
    {
      user: ctx.user,
      resource_name: ctx.order.resource_name,
      plan_name: ctx.order.old_plan_name || 'Default',
    },
  );
  if (ctx.approved) {
    return msg + ' ' + ctx.approved;
  } else {
    return msg;
  }
};

const getContext = (order: OrderDetails, offering: Offering): Context => {
  let user = order.created_by_full_name;
  if (order.created_by_civil_number) {
    user += ` (ID: ${order.created_by_civil_number})`;
  }
  let approved;
  if (order.consumer_reviewed_at && order.consumer_reviewed_by) {
    approved = translate('{user} has approved it on {date} at {time}.', {
      user: order.consumer_reviewed_by,
      date: DateTime.fromISO(order.consumer_reviewed_at).toISODate(),
      time: formatTime(DateTime.fromISO(order.consumer_reviewed_at)),
    });
  }
  return { user, approved, order, components: offering.components };
};

const getMessage = (order: OrderDetails, offering: Offering): string => {
  const ctx = getContext(order, offering);
  if (order.type === 'Create') {
    return getCreateSummary(ctx);
  } else if (order.type === 'Update') {
    return getUpdateSummary(ctx);
  } else if (order.type === 'Terminate') {
    return getTerminateSummary(ctx);
  }
};

export const OrderSummaryMessage: FunctionComponent<OrderSummaryProps> = (
  props,
) => {
  const message = useMemo(
    () => getMessage(props.order, props.offering),
    [props.order, props.offering],
  );
  return <>{message}</>;
};
