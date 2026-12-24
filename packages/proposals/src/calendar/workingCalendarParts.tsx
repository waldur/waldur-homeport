import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { Info } from 'luxon';
import { FunctionComponent } from 'react';
import { DateField, withEditField } from 'waldur-form';
import { formatDate, getDateLocale, translate } from 'waldur-i18n-runtime';
import type { NonWorkingPeriod } from 'waldur-js-client';
import { BaseButton, Input } from 'waldur-ui';

/** The weekdays' names in the UI language, Monday first: the backend
 * numbers them 0 (Monday) to 6 (Sunday). */
export const weekdayNames = (): string[] =>
  Info.weekdays('long', { locale: getDateLocale() });

export const formatWeekdays = (days: number[] | null | undefined) =>
  days?.length
    ? [...days]
        .sort()
        .map((day) => weekdayNames()[day])
        .join(', ')
    : null;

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

/** A period off, as the working calendar shows it: its days, then its
 * name in brackets. */
export const formatPeriod = (period: NonWorkingPeriod) => {
  const days =
    period.end && period.end !== period.start
      ? `${formatDate(period.start)} – ${formatDate(period.end)}`
      : formatDate(period.start);
  return period.name ? `${days} (${period.name})` : days;
};

export const PeriodsDisplay = ({ periods }: { periods: NonWorkingPeriod[] }) =>
  periods?.length ? (
    <ul className="m-0 list-none p-0">
      {periods.map((period, index) => (
        <li key={index}>{formatPeriod(period)}</li>
      ))}
    </ul>
  ) : null;

/** The periods an edit dialog saves: the rows left without a first day
 * dropped, a blank last day as none, names trimmed. */
export const cleanPeriods = (periods: NonWorkingPeriod[] | null | undefined) =>
  (periods ?? [])
    .filter((period) => period.start)
    .map((period) => ({
      start: period.start,
      end: period.end || null,
      name: (period.name || '').trim(),
    }));

export interface ListFieldProps<T> {
  input: { name?: string; value: T[] | ''; onChange(value: T[]): void };
}

/** The input a DateField gets for one row's date: the row, not the form,
 * holds the value. */
export const dateInput = (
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

export const listOf = <T,>(value: T[] | '' | null | undefined): T[] =>
  Array.isArray(value) ? value : [];

export const RemoveButton = ({
  onClick,
  label,
}: {
  onClick(): void;
  label: string;
}) => (
  <BaseButton
    size="sm"
    variant="tertiary"
    onClick={onClick}
    label={translate('Remove')}
    aria-label={label}
    iconNode={<TrashIcon weight="bold" />}
  />
);

export const AddButton = ({
  onClick,
  label,
}: {
  onClick(): void;
  label: string;
}) => (
  <BaseButton
    size="sm"
    variant="tertiary"
    onClick={onClick}
    label={label}
    iconNode={<PlusIcon weight="bold" />}
  />
);

interface PeriodsFieldLabels {
  add: string;
  remove: string;
  namePlaceholder: string;
}

const closureLabels = (): PeriodsFieldLabels => ({
  add: translate('Add closure'),
  remove: translate('Remove closure'),
  namePlaceholder: translate('Name, e.g. Summer closure'),
});

/** Periods off: a first day, an optional last day and a name each. */
export const PeriodsField: FunctionComponent<
  ListFieldProps<NonWorkingPeriod> & { labels?: PeriodsFieldLabels }
> = ({ input, labels = closureLabels() }) => {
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
              placeholder={labels.namePlaceholder}
              aria-label={translate('Name')}
            />
          </div>
          <div className="md:col-span-2">
            <RemoveButton
              onClick={() =>
                input.onChange(periods.filter((_, at) => at !== index))
              }
              label={labels.remove}
            />
          </div>
        </div>
      ))}
      <div>
        <AddButton
          onClick={() =>
            input.onChange([...periods, { start: '', end: null, name: '' }])
          }
          label={labels.add}
        />
      </div>
    </div>
  );
};

// No periods is no element at all, so the row shows a dash as the
// others do.
export const PeriodsEditField = withEditField(PeriodsField, {
  displayValue: (value) =>
    value?.length ? <PeriodsDisplay periods={value} /> : null,
});
