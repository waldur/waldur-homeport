import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { Info } from 'luxon';
import { FunctionComponent } from 'react';
import type { NonWorkingPeriod } from 'waldur-js-client';

import { BaseButton, Checkbox, Input } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { CountrySelectField } from '@/form/CountrySelectField';
import { DateField } from '@/form/DateField';
import { TimezoneField } from '@/form/TimezoneField';
import { withEditField } from '@/form/withEditField';
import { translate } from '@/i18n';
import { getDateLocale } from '@/i18n/LanguageUtilsService';

/** The weekdays' names in the UI language, Monday first: the backend
 * numbers them 0 (Monday) to 6 (Sunday). */
const weekdayNames = (): string[] =>
  Info.weekdays('long', { locale: getDateLocale() });

export const formatWeekdays = (days: number[] | null | undefined) =>
  days?.length
    ? [...days]
        .sort()
        .map((day) => weekdayNames()[day])
        .join(', ')
    : null;

export const formatPeriod = (period: NonWorkingPeriod) => {
  const days =
    period.end && period.end !== period.start
      ? `${formatDate(period.start)} – ${formatDate(period.end)}`
      : formatDate(period.start);
  return period.name ? `${days} (${period.name})` : days;
};

const PeriodsDisplay = ({ periods }: { periods: NonWorkingPeriod[] }) =>
  periods?.length ? (
    <ul className="m-0 list-none p-0">
      {periods.map((period, index) => (
        <li key={index}>{formatPeriod(period)}</li>
      ))}
    </ul>
  ) : null;

interface ListFieldProps<T> {
  input: { name?: string; value: T[] | ''; onChange(value: T[]): void };
}

/** The input a DateField gets for one row's date: the row, not the form,
 * holds the value. */
const dateInput = (
  name: string,
  value: string | null | undefined,
  onChange: (value: string | null) => void,
) => ({
  name,
  value: value ?? '',
  onChange,
  onBlur: () => undefined,
  onFocus: () => undefined,
});

const listOf = <T,>(value: T[] | '' | null | undefined): T[] =>
  Array.isArray(value) ? value : [];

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

const RemoveButton = ({ onClick, label }) => (
  <BaseButton
    size="sm"
    variant="tertiary"
    onClick={onClick}
    label={translate('Remove')}
    aria-label={label}
    iconNode={<TrashIcon weight="bold" />}
  />
);

const AddButton = ({ onClick, label }) => (
  <BaseButton
    size="sm"
    variant="tertiary"
    onClick={onClick}
    label={label}
    iconNode={<PlusIcon weight="bold" />}
  />
);

/** Closures: a first day, an optional last day and a name each. */
export const PeriodsField: FunctionComponent<
  ListFieldProps<NonWorkingPeriod>
> = ({ input }) => {
  const periods = listOf(input.value);
  const change = (index: number, values: Partial<NonWorkingPeriod>) =>
    input.onChange(
      periods.map((period, at) =>
        at === index ? { ...period, ...values } : period,
      ),
    );
  return (
    <div className="flex flex-col gap-3">
      {periods.map((period, index) => (
        <div
          key={index}
          className="grid grid-cols-1 items-center gap-2 md:grid-cols-12"
          data-testid="closure-row"
        >
          <div className="md:col-span-3">
            <DateField
              input={dateInput(
                `closure-${index}-start`,
                period.start,
                (start) => change(index, { start }),
              )}
              placeholder={translate('First day')}
              isClearable={false}
            />
          </div>
          <div className="md:col-span-3">
            <DateField
              input={dateInput(
                `closure-${index}-end`,
                period.end ?? '',
                (end) => change(index, { end }),
              )}
              minDate={period.start || undefined}
              placeholder={translate('Last day')}
            />
          </div>
          <div className="md:col-span-4">
            <Input
              value={period.name ?? ''}
              onChange={(event) => change(index, { name: event.target.value })}
              placeholder={translate('Name, e.g. Summer closure')}
              aria-label={translate('Name')}
            />
          </div>
          <div className="md:col-span-2">
            <RemoveButton
              onClick={() =>
                input.onChange(periods.filter((_, at) => at !== index))
              }
              label={translate('Remove closure')}
            />
          </div>
        </div>
      ))}
      <div>
        <AddButton
          onClick={() =>
            input.onChange([...periods, { start: '', end: null, name: '' }])
          }
          label={translate('Add closure')}
        />
      </div>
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

/** The country's name in the UI language, or the code when it has none. */
export const countryName = (code?: string | null) => {
  if (!code) return null;
  try {
    return (
      new Intl.DisplayNames([getDateLocale()], { type: 'region' }).of(code) ??
      code
    );
  } catch {
    return code;
  }
};

export const HolidayCountryEditField = withEditField(CountrySelectField, {
  displayValue: (value) => countryName(value),
});

// No closures is no element at all, so the row shows a dash as the
// others do.
export const PeriodsEditField = withEditField(PeriodsField, {
  displayValue: (value) =>
    value?.length ? <PeriodsDisplay periods={value} /> : null,
});

export const DatesEditField = withEditField(DatesField, {
  displayValue: (value: string[]) =>
    value?.length ? value.map((date) => formatDate(date)).join(', ') : null,
});

export const TimezoneEditField = withEditField(TimezoneField);
