import { DateTime } from 'luxon';
import { useMemo } from 'react';
import {
  PublicOfferingDetails,
  ProviderPlanDetails as Plan,
} from 'waldur-js-client';

import { combinePrices } from 'waldur-marketplace';

import { ENV } from '@/core/config';
import { formatCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { getPrepaidDurationMonths } from '@/marketplace/common/prepaidTotalDisplay';
import { getFormLimitParser } from '@/marketplace/common/registry';
import { useOrderFormData } from '@/marketplace/deploy/selectors';
import { Limits } from '@/marketplace/details/types';

import { Component, PricesData } from './types';

export {
  combinePrices,
  getBasePlanPeriod,
  getMonthlyPriceIndex,
  getOrderTotals,
  getPlanPeriodSuffix,
  LIMIT_PERIODS,
  useComponentsDetailPrices,
} from 'waldur-marketplace';

interface OrderPricesProps {
  offering: Pick<PublicOfferingDetails, 'type' | 'components' | 'plans'>;
  plan?: any;
  limits?: any;
  order?: any;
  viewMode?: boolean;
  type?: string;
  /**
   * Length of a prepaid subscription named in months rather than by an end
   * date, for the surfaces that have no start date to hang one on (see
   * PrepaidMonthsMode).
   */
  prepaidDurationMonths?: number;
}

// Prices track the form values (plan/limits/dates). Requires a surrounding
// <Form> — useOrderFormData reads it via useFormState. In read-only viewMode
// the caller supplies an inert Form (see TabbedPlanComponents), so formData is
// empty and prices fall back to the passed plan/limits.
export const useOrderPrices = (props: OrderPricesProps): PricesData =>
  usePricesFromFormData(props, useOrderFormData());

const usePricesFromFormData = (
  props: OrderPricesProps,
  formData: any,
): PricesData => {
  const plan: Plan = useMemo(() => {
    if (props.viewMode && props.order) {
      if (props.order.plan_uuid) {
        if (props.type && props.type === 'old') {
          return props.offering.plans?.find(
            (plan) => plan.uuid === props.order.old_plan_uuid,
          );
        }
        return props.offering.plans?.find(
          (plan) => plan.uuid === props.order.plan_uuid,
        );
      } else {
        return props.offering.plans?.[0];
      }
    }
    return formData?.plan || props.plan;
  }, [props, formData]);

  const limits: Limits = useMemo(() => {
    const limitParser = getFormLimitParser(props.offering.type);
    if (props.viewMode && props.order) {
      // An order always answers the question, even when it requested no limits
      // at all — normalise so its plan never reads as "chosen at order time".
      return limitParser(props.order.limits) || {};
    }
    return formData?.limits || props.limits;
  }, [props, formData]);

  const startDate = formData?.start_date;
  // combinePrices takes dates; the month it lands in is irrelevant.
  const endDate = props.prepaidDurationMonths
    ? DateTime.fromISO(startDate || DateTime.now().toISODate())
        .plus({ months: props.prepaidDurationMonths })
        .toISODate()
    : formData?.attributes?.end_date;

  return useMemo(
    () => combinePrices(plan, limits, {}, props.offering, endDate, startDate),
    [plan, limits, props.offering, endDate, startDate],
  );
};

interface CostParts {
  total: string;
  details: string;
}

/**
 * Generates an object with total cost and calculation details for a prepaid component.
 * @param component The offering component, whose `amount` is the total for the period.
 * @param endDate The subscription end date, used to calculate duration.
 * @returns An object with `total` and `details` strings.
 */
export const getPrepaidCostParts = (
  component: Component,
  endDate: string,
  startDate?: string,
): CostParts => {
  const currency = ENV.plugins.WALDUR_CORE.CURRENCY_NAME;
  const formattedTotal = formatCurrency(component.subTotal, currency, 4);

  // Don't show details if the price or amount is zero
  if (component.price === 0 || component.amount === 0) {
    return {
      total: formattedTotal,
      details: '', // Return empty details string
    };
  }

  const effectiveStartDate = startDate || DateTime.now().toISODate();
  // The component carries the duration it was priced with — the only figure
  // available where the period is a length (see PrepaidMonthsMode).
  const durationInMonths =
    component.durationInMonths ??
    getPrepaidDurationMonths(effectiveStartDate, endDate);

  // The component.amount is the total for the whole period.
  // We need the base amount per month for the details string.
  const baseAmount =
    durationInMonths > 0
      ? component.amount / durationInMonths
      : component.amount;

  const formattedPrice = formatCurrency(component.price, currency, 4);
  const calculationBase = `(${baseAmount} ${component.measured_unit} × ${formattedPrice})`;

  // Only add the duration part if it's more than one month
  const durationDetails =
    durationInMonths > 1 ? ` x ${durationInMonths} ${translate('mo')}` : '';

  return {
    total: formattedTotal,
    details: `${calculationBase}${durationDetails}`,
  };
};
