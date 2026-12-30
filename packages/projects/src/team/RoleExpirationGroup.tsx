import { DateTime } from 'luxon';
import { FC } from 'react';
import { DateGroup } from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';

/** When a role ends; from tomorrow on. */
export const RoleExpirationGroup: FC<{ disabled?: boolean }> = ({
  disabled,
}) => {
  return (
    <DateGroup
      name="expiration_time"
      disabled={disabled}
      minDate={DateTime.now().plus({ days: 1 }).toISO()}
      label={translate('Role expires on')}
      spaceless
    />
  );
};
