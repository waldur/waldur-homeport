import { translate } from '@/i18n';

/**
 * The unit of a report's figures. The API carries them as whole counts, in a
 * field called `seconds`: 3600 to the unit for time, 1000000 for a currency.
 */
export interface UsageUnit {
  name: string;
  counts_per_unit: number;
}

const COUNTS_PER_HOUR = 3600;

/** A report from before units says nothing, and its figures are in hours. */
const isHours = (unit?: UsageUnit) =>
  !unit || unit.counts_per_unit === COUNTS_PER_HOUR;

export const countsToAmount = (counts: number, unit?: UsageUnit): number =>
  counts / (unit?.counts_per_unit || COUNTS_PER_HOUR);

export const roundAmount = (amount: number): number =>
  Math.round(amount * 100) / 100;

/** "h" for any unit of time, else the unit's name, e.g. "GBP". */
export const getUnitLabel = (unit?: UsageUnit): string =>
  isHours(unit) ? 'h' : unit.name;

export const formatAmount = (value: string, unit?: UsageUnit): string =>
  isHours(unit)
    ? translate('{value} h', { value })
    : translate('{value} {unit}', { value, unit: unit.name });

export const getUsageLabel = (unit?: UsageUnit): string =>
  isHours(unit)
    ? translate('Usage (h)')
    : translate('Usage ({unit})', { unit: unit.name });

export const getUsageAxisLabel = (
  component: string,
  unit?: UsageUnit,
): string => {
  if (component === 'total') {
    return isHours(unit) ? translate('Usage (hours)') : getUsageLabel(unit);
  }
  const name = component.charAt(0).toUpperCase() + component.slice(1);
  return isHours(unit)
    ? translate('{component} (hours)', { component: name })
    : translate('{component} ({unit})', { component: name, unit: unit.name });
};

export const getTotalUsageLabel = (unit?: UsageUnit): string =>
  isHours(unit)
    ? translate('Total usage (h)')
    : translate('Total usage ({unit})', { unit: unit.name });

export const getTotalLabel = (unit?: UsageUnit): string =>
  isHours(unit)
    ? translate('Total (h)')
    : translate('Total ({unit})', { unit: unit.name });
