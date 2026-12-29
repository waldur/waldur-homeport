import { DateTime } from 'luxon';
import { useMemo } from 'react';
import { useFormState } from 'react-final-form';
import {
  Project,
  PublicOfferingDetails,
  ProviderPlanDetails as Plan,
} from 'waldur-js-client';

import { getFormLimitParser } from './limitUnits';
import { combinePrices } from './prices';
import { Limits, PricesData } from './types';

/** The fields of an order form that its prices and prepaid period depend on. */
interface OrderFormValues {
  plan?: Plan;
  limits?: Limits;
  start_date?: string;
  project?: Pick<Project, 'end_date'>;
  attributes?: Record<string, any>;
}

export const useOrderFormValues = () => {
  const { values } = useFormState<OrderFormValues>({
    subscription: { values: true },
  });
  return values;
};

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
// <Form> — useOrderFormValues reads it via useFormState. In read-only viewMode
// the caller supplies an inert Form (see TabbedPlanComponents), so formData is
// empty and prices fall back to the passed plan/limits.
export const useOrderPrices = (props: OrderPricesProps): PricesData =>
  usePricesFromFormData(props, useOrderFormValues());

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
