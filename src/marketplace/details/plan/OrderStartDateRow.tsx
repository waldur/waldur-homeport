import { Field } from 'react-final-form';
import { Offering, PublicOfferingDetails } from 'waldur-js-client';

import { PropertyItem } from 'waldur-ui';

import { ENV } from '@/core/config';
import { required } from '@/core/validators';
import { DateField } from '@/form/DateField';
import { translate } from '@/i18n';
import { useOrderFormData } from '@/marketplace/deploy/selectors';
import {
  isOrderStartDateRequired,
  useOrderStartDateBounds,
} from '@/marketplace/deploy/steps/useOrderStartDateBounds';

/** When a prepaid subscription starts, asked beside how long it runs. */
export const OrderStartDateRow = ({
  offering,
}: {
  offering: PublicOfferingDetails | Offering;
}) => {
  const { project } = useOrderFormData();
  const isStartDateRequired = isOrderStartDateRequired(offering);
  const dateFieldProps = useOrderStartDateBounds(project, isStartDateRequired);

  if (!ENV.plugins.WALDUR_CORE.ENABLE_ORDER_START_DATE) {
    return null;
  }

  return (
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
  );
};
