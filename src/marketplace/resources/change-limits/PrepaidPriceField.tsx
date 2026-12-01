import { FunctionComponent } from 'react';
import { LimitChangeEstimateLine } from 'waldur-js-client';

import { FormText } from 'waldur-ui';

import { defaultCurrency } from '@/core/formatCurrency';
import { translate } from '@/i18n';
import { formatDiscountPercent } from '@/marketplace/resources/renew-allocation/RenewalCostBreakdown';

interface PrepaidPriceFieldProps {
  /** What is charged now, net of the discount; negative for a credit. */
  price: number;
  /** E.g. " for remaining 8 months". */
  suffix: string;
  line?: LimitChangeEstimateLine;
}

/**
 * The charge for a prepaid limit change, and the volume discount behind it.
 * The discount tier is set by the whole allocation, not by the units changed,
 * so the note names the allocation: 50 → 200 TB is priced at the 200 TB tier.
 */
export const PrepaidPriceField: FunctionComponent<PrepaidPriceFieldProps> = ({
  price,
  suffix,
  line,
}) => {
  const credit = price < 0;
  const percent = line ? formatDiscountPercent(line.discount_percent) : 0;
  return (
    <>
      {credit
        ? translate('Credit {amount}', {
            amount: defaultCurrency(Math.abs(price)),
          })
        : defaultCurrency(price)}
      {suffix}
      {line && percent > 0 ? (
        <FormText as="div" className="text-success">
          {credit
            ? translate(
                'Credited at the {percent}% volume discount it was charged with: {amount} less',
                {
                  percent,
                  amount: defaultCurrency(
                    Math.abs(Number(line.discount_total)),
                  ),
                },
              )
            : translate(
                '{allocation} {unit} allocation: {percent}% volume discount, {amount} off',
                {
                  allocation: line.new_limit,
                  unit: line.measured_unit,
                  percent,
                  amount: defaultCurrency(Number(line.discount_total)),
                },
              )}
        </FormText>
      ) : null}
      {line?.discount_deferred ? (
        <FormText as="div" variant="muted">
          {translate(
            "A volume discount on your organization's total allocation is applied on the invoice",
          )}
        </FormText>
      ) : null}
    </>
  );
};
