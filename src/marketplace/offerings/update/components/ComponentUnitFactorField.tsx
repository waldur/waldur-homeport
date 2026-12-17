import React from 'react';

import { composeValidators, required } from '@/core/validators';
import { NumberGroup } from '@/form';
import { translate } from '@/i18n';

/**
 * A whole number, 1 or more. The site agent multiplies limits by it and
 * divides usage by it, so 0 would write zero limits and divide by zero.
 */
const unitFactorValidator = composeValidators(
  required,
  (value: number | string) => {
    const number = Number(value);
    return Number.isInteger(number) && number >= 1
      ? undefined
      : translate('Enter a whole number, 1 or more.');
  },
);

/**
 * How many backend units make one measured unit.
 *
 * Only the site agent reads it, so the form shows it on site-agent offerings
 * alone. A built-in component keeps it editable: the agent converts every
 * component with it.
 */
export const ComponentUnitFactorField: React.FC<{ readOnly?: boolean }> = ({
  readOnly,
}) => (
  <NumberGroup
    name="unit_factor"
    label={translate('Unit factor')}
    description={translate(
      'How many backend units make one measured unit, e.g. 60 when the backend counts CPU-minutes and the measured unit is CPU-hours. The site agent converts limits and usage with it.',
    )}
    // The input hands over text; the API takes a number. An empty field stays
    // empty, so `required` reports it instead of it turning into 0.
    parse={(value) =>
      value === '' || value === null || value === undefined
        ? undefined
        : Number(value)
    }
    // Below 1 is pulled back to 1 when the field is left.
    min={1}
    step={1}
    required
    validate={unitFactorValidator}
    disabled={readOnly}
    space={4}
  />
);
