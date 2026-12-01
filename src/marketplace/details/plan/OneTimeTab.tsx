import { useMemo } from 'react';
import { Field } from 'react-final-form';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { ENV } from '@/core/config';
import { required } from '@/core/validators';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { DateField } from '@/form/DateField';
import { translate } from '@/i18n';
import { useOrderFormData } from '@/marketplace/deploy/selectors';
import {
  isOrderStartDateRequired,
  useOrderStartDateBounds,
} from '@/marketplace/deploy/steps/useOrderStartDateBounds';

import { ComponentRowTotal } from './ComponentRowTotal';
import { ControlRows } from './ControlRows';
import { FixedRows } from './FixedRows';
import { mergePrepaidConstraints } from './prepaidConstraints';
import { PrepaidDurationSelector } from './PrepaidDurationSelector';
import { PrepaidRows } from './PrepaidRows';

export const OneTimeTab = ({
  oneTime,
  viewMode,
  concealBillingInfo = false,
  offering,
}) => {
  const shouldConcealPrices =
    isFeatureVisible(MarketplaceFeatures.conceal_prices) || concealBillingInfo;
  const { project } = useOrderFormData();

  const isStartDateRequired = isOrderStartDateRequired(offering);

  const dateFieldProps = useOrderStartDateBounds(project, isStartDateRequired);

  const prepaidConstraints = useMemo(
    () => mergePrepaidConstraints(oneTime.prepaidRows),
    [oneTime.prepaidRows],
  );

  const showStartDateHere =
    oneTime.prepaidRows.length > 0 &&
    !viewMode &&
    ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE;

  return (
    <section>
      <PropertyList>
        {/* One */}
        {oneTime.initialRows.length > 0 && (
          <FixedRows
            components={oneTime.initialRows}
            hidePrices={shouldConcealPrices}
            activePriceIndex={0}
          />
        )}

        {oneTime.prepaidRows.length > 0 && (
          <PrepaidRows
            components={oneTime.prepaidRows}
            overageComponents={oneTime.overageRows}
            viewMode={viewMode}
          />
        )}

        {/* Few */}
        {oneTime.switchRows.length > 0 && (
          <FixedRows
            components={oneTime.switchRows}
            hidePrices={shouldConcealPrices}
            activePriceIndex={0}
          />
        )}

        {/* Limit */}
        {oneTime.totalLimitedRows.length > 0 && (
          <ControlRows
            components={oneTime.totalLimitedRows}
            hidePrices={Boolean(shouldConcealPrices)}
            viewMode={viewMode}
            activePriceIndex={0}
            offering={offering}
          />
        )}

        {showStartDateHere && (
          <PropertyItem
            label={translate('Start date')}
            tooltip={
              isStartDateRequired
                ? translate('This offering requires a start date.')
                : translate(
                    'If not set, the order is processed immediately after approval.',
                  )
            }
            value={
              <div className="max-w-[200px]">
                <Field
                  name="start_date"
                  validate={isStartDateRequired ? required : undefined}
                >
                  {({ input, meta }) => (
                    <DateField input={input} meta={meta} {...dateFieldProps} />
                  )}
                </Field>
              </div>
            }
          />
        )}

        {oneTime.prepaidRows.length > 0 && !viewMode && (
          <PrepaidDurationSelector
            constraints={prepaidConstraints}
            components={oneTime.prepaidRows}
          />
        )}

        {!shouldConcealPrices && (
          <ComponentRowTotal
            amount={oneTime.oneTimeTotal}
            isFloor={
              viewMode &&
              oneTime.totalLimitedRows.some(
                (component) => component.quantityUnknown,
              )
            }
          />
        )}
      </PropertyList>
    </section>
  );
};
