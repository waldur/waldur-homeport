import { FC } from 'react';

import { AlertItem } from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import {
  getPlanBillingModeLabel,
  PlanBilling,
  PlanLimitPeriod,
} from '@/marketplace/details/plan/billingMode';

export interface BilledLimit {
  type: string;
  name: string;
  limit: number;
  measured_unit: string;
  price: number;
  subTotal: number;
}

interface PlanSwitchModeExplanationProps {
  currentMode: PlanBilling | null;
  targetMode: PlanBilling | null;
  /** For a limit-based plan, the period it bills its limits for. */
  currentLimitPeriod?: PlanLimitPeriod;
  targetLimitPeriod?: PlanLimitPeriod;
  currentPlanName: string;
  targetPlanName: string;
  /** Limits the target plan will bill, shown for a switch onto a limit plan. */
  billedLimits?: BilledLimit[];
  billingPeriod?: string;
  concealPrices?: boolean;
}

interface SecondMonthlyFeeNoticeProps {
  currentPlanName: string;
  targetPlanName: string;
  /** What each plan charges for the resource's limits per month. */
  currentFee: number;
  targetFee: number;
  concealPrices?: boolean;
}

/**
 * A monthly fee is not split by day, so moving between two plans that both have
 * one charges both of them in the month of the move.
 */
export const SecondMonthlyFeeNotice: FC<SecondMonthlyFeeNoticeProps> = ({
  currentPlanName,
  targetPlanName,
  currentFee,
  targetFee,
  concealPrices,
}) => {
  if (!currentFee || !targetFee) {
    return null;
  }
  return (
    <AlertItem
      className="mt-3"
      variant="warning"
      title={translate("This month's fee is charged under both plans")}
      body={
        <p className="mb-0">
          {concealPrices
            ? translate(
                'The monthly fee of "{current}" stays on this month\'s invoice, and the full monthly fee of "{target}" is added to it, unless the resource was on that plan earlier this month. From next month only "{target}" is charged.',
                { current: currentPlanName, target: targetPlanName },
              )
            : translate(
                'The monthly fee of "{current}" ({currentFee}) stays on this month\'s invoice, and the full monthly fee of "{target}" ({targetFee}) is added to it, unless the resource was on that plan earlier this month. From next month only "{target}" is charged.',
                {
                  current: currentPlanName,
                  target: targetPlanName,
                  currentFee: defaultCurrency(currentFee),
                  targetFee: defaultCurrency(targetFee),
                },
              )}
        </p>
      }
    />
  );
};

/**
 * What changes for the customer when the billing of the plan changes.
 * Rendered only when the two plans bill differently.
 */
export const PlanSwitchModeExplanation: FC<PlanSwitchModeExplanationProps> = ({
  currentMode,
  targetMode,
  currentLimitPeriod,
  targetLimitPeriod,
  currentPlanName,
  targetPlanName,
  billedLimits = [],
  billingPeriod,
  concealPrices,
}) => {
  if (!currentMode || !targetMode || currentMode === targetMode) {
    return null;
  }
  const total = billedLimits.reduce((sum, row) => sum + row.subTotal, 0);
  const limitToUsage = currentMode === 'limit' && targetMode === 'usage';
  const usageToLimit = currentMode === 'usage' && targetMode === 'limit';
  const summary = limitToUsage
    ? translate(
        'Switching from limit-based to usage-based billing. The fee of "{current}" is charged for its current billing period: a monthly plan keeps this month\'s fee, a daily plan is charged for the days used. From then on you are billed for actual consumption at the rates of "{target}"; nothing is charged in advance. Your quotas stay unchanged and now cap usage instead of being billed.',
        { current: currentPlanName, target: targetPlanName },
      )
    : usageToLimit
      ? translate(
          'Switching from usage-based to limit-based billing. Usage accrued this month before the switch is invoiced at the rates of "{current}". From the switch the fee of "{target}" applies for its billing period (the whole month for a monthly plan, per day for a daily plan), based on your current quotas:',
          { current: currentPlanName, target: targetPlanName },
        )
      : translate(
          'The billing model changes from {current} to {target} on the day of the switch.',
          {
            current: getPlanBillingModeLabel(currentMode, currentLimitPeriod),
            target: getPlanBillingModeLabel(targetMode, targetLimitPeriod),
          },
        );
  return (
    <AlertItem
      className="mt-3"
      variant="info"
      title={translate('Billing changes with this plan')}
      body={
        <>
          <p className="mb-1.5">{summary}</p>
          {usageToLimit && billedLimits.length > 0 && (
            <ul className="mb-1.5">
              {billedLimits.map((row) => (
                <li key={row.name}>
                  {row.name}: {row.limit} {row.measured_unit}
                  {!concealPrices &&
                    ` × ${defaultCurrency(row.price)} = ${defaultCurrency(row.subTotal)}`}
                </li>
              ))}
              {!concealPrices && (
                <li className="font-medium">
                  {translate('Fee: {amount}', {
                    amount: defaultCurrency(total),
                  })}
                  {billingPeriod ? ` / ${billingPeriod}` : ''}
                </li>
              )}
            </ul>
          )}
          {billingPeriod && (
            <p className="mb-0">
              {translate('Both plans use the same billing period ({period}).', {
                period: billingPeriod,
              })}
            </p>
          )}
        </>
      }
    />
  );
};
