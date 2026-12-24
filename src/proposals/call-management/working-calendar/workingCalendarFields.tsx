import { FunctionComponent } from 'react';

import {
  AddButton,
  countryName,
  dateInput,
  formatWeekdays,
  ListFieldProps,
  listOf,
  RemoveButton,
  weekdayNames,
} from 'waldur-proposals';
import { Checkbox } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { CountrySelectField } from '@/form/CountrySelectField';
import { DateField } from '@/form/DateField';
import { TimezoneField } from '@/form/TimezoneField';
import { withEditField } from '@/form/withEditField';
import { translate } from '@/i18n';

// The period editor moved to waldur-proposals, where the Call designer
// edits a call's own days off with it too.
export {
  countryName,
  formatPeriod,
  formatWeekdays,
  PeriodsEditField,
  PeriodsField,
} from 'waldur-proposals';

export const WeekdaysField: FunctionComponent<ListFieldProps<number>> = ({
  input,
}) => {
  const days = listOf(input.value);
  return (
    <div
      className="flex flex-wrap gap-x-5 gap-y-2"
      role="group"
      aria-label={translate('Weekend days')}
    >
      {weekdayNames().map((name, day) => (
        <Checkbox
          key={day}
          label={name}
          checked={days.includes(day)}
          onCheckedChange={(checked) =>
            input.onChange(
              checked
                ? [...days, day].sort()
                : days.filter((item) => item !== day),
            )
          }
        />
      ))}
    </div>
  );
};

/** Public holidays the organization works anyway: a date each. */
export const DatesField: FunctionComponent<ListFieldProps<string>> = ({
  input,
}) => {
  const dates = listOf(input.value);
  return (
    <div className="flex flex-col gap-3">
      {dates.map((date, index) => (
        <div
          key={index}
          className="flex items-center gap-2"
          data-testid="worked-holiday-row"
        >
          <DateField
            input={dateInput(`worked-holiday-${index}`, date, (value) =>
              input.onChange(
                dates.map((item, at) => (at === index ? value : item)),
              ),
            )}
            isClearable={false}
          />
          <RemoveButton
            onClick={() =>
              input.onChange(dates.filter((_, at) => at !== index))
            }
            label={translate('Remove date')}
          />
        </div>
      ))}
      <div>
        <AddButton
          onClick={() => input.onChange([...dates, ''])}
          label={translate('Add date')}
        />
      </div>
    </div>
  );
};

export const WeekdaysEditField = withEditField(WeekdaysField, {
  displayValue: (value) => formatWeekdays(value),
});

export const HolidayCountryEditField = withEditField(CountrySelectField, {
  displayValue: (value) => countryName(value),
});

export const DatesEditField = withEditField(DatesField, {
  displayValue: (value: string[]) =>
    value?.length ? value.map((date) => formatDate(date)).join(', ') : null,
});

export const TimezoneEditField = withEditField(TimezoneField);
