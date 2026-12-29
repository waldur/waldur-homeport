import { DateTime } from 'luxon';
import { formatCurrency, translate } from 'waldur-i18n-runtime';

import { getPrepaidDurationMonths } from './prepaidTotalDisplay';
import { Component } from './types';

interface CostParts {
  total: string;
  details: string;
}

/**
 * Generates an object with total cost and calculation details for a prepaid component.
 * @param component The offering component, whose `amount` is the total for the period.
 * @param currency The currency to state the prices in.
 * @param endDate The subscription end date, used to calculate duration.
 * @returns An object with `total` and `details` strings.
 */
export const getPrepaidCostParts = (
  component: Component,
  currency: string,
  endDate: string,
  startDate?: string,
): CostParts => {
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
