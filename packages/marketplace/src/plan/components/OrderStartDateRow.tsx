import { Field } from 'react-final-form';
import { DateField, required } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { PropertyItem } from 'waldur-ui';

import {
  isOrderStartDateRequired,
  useOrderStartDateBounds,
} from '../orderStartDate';

/** When a prepaid subscription starts, asked beside how long it runs. Shown
 * where the deployment allows start dates (`ENABLE_ORDER_START_DATE`). */
export const OrderStartDateRow = ({
  offering,
  project,
}: {
  offering: { plugin_options?: object };
  /** The project ordered in, once there is one. */
  project?: Parameters<typeof useOrderStartDateBounds>[0];
}) => {
  const isStartDateRequired = isOrderStartDateRequired(offering, true);
  const dateFieldProps = useOrderStartDateBounds(project, isStartDateRequired);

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
