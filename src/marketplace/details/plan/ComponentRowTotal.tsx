import { Switch } from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { DASH_ESCAPE_CODE } from '@/table/constants';

import { usePlanTotalsVisible } from './planTotalsVisibility';
import { PlanPeriod } from './types';

export const ComponentRowTotal = (props: {
  amount: number;
  period?: PlanPeriod;
  setPeriod?;
  /**
   * Set when some components have no quantity yet, so the amount is the
   * lowest the plan can cost rather than its price.
   */
  isFloor?: boolean;
  /**
   * Set when usage-based components are part of the plan: their cost is only
   * known once usage is reported, so the total is a floor plus usage.
   */
  hasUsage?: boolean;
}) => {
  const showsTotals = usePlanTotalsVisible();
  if (!showsTotals) {
    return null;
  }
  const amount =
    defaultCurrency(props.amount ?? 0) +
    (props.period ? (props.period === 'annual' ? ' /year' : ' /month') : '');
  const usageAmount = props.hasUsage
    ? props.amount
      ? translate('{amount} + usage', { amount })
      : translate('Billed by usage')
    : null;
  return (
    <div className="col-span-full flex min-h-[52px] items-center justify-between border-t border-secondary py-4 last:border-b-0">
      <span className="text-base font-normal text-secondary">
        {translate('Total')}
      </span>
      <div className="flex items-center justify-end gap-3">
        {props.period && props.setPeriod && (
          <Switch
            label={translate('Yearly estimate')}
            checked={props.period === 'monthly' ? false : true}
            size="sm"
            onCheckedChange={(value) =>
              props.setPeriod(value ? 'annual' : 'monthly')
            }
          />
        )}
        <span className="text-base text-secondary min-w-[150px] text-end font-medium">
          {usageAmount
            ? usageAmount
            : !props.isFloor
              ? amount
              : // Nothing in the plan has a known quantity, so there is no
                // floor to quote either — "From 0.00" would read as free.
                props.amount
                ? translate('From {amount}', { amount })
                : DASH_ESCAPE_CODE}
        </span>
      </div>
    </div>
  );
};
