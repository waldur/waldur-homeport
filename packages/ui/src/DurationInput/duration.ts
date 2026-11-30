export type DurationUnit = 's' | 'm' | 'h' | 'd';

/** Seconds in one of each unit, smallest first. */
export const UNIT_SECONDS: Record<DurationUnit, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
};

const UNITS_ASCENDING = Object.keys(UNIT_SECONDS) as DurationUnit[];

const SUFFIXED = /^\s*(\d+)\s*([smhd])\s*$/;
const PLAIN_SECONDS = /^\s*(\d+)\s*$/;

/**
 * A duration in the API's form ("30m", "4h", "2d", "90s"), or a plain count
 * of seconds ("5400", or a number), in seconds; null when it is none of
 * those: empty, negative, fractional, another unit, or other text.
 */
export const parseDuration = (
  value: string | number | null | undefined,
): number | null => {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  if (!value) return null;
  const suffixed = SUFFIXED.exec(value);
  if (suffixed) {
    return Number(suffixed[1]) * UNIT_SECONDS[suffixed[2] as DurationUnit];
  }
  const plain = PLAIN_SECONDS.exec(value);
  return plain ? Number(plain[1]) : null;
};

/**
 * The amount and the unit to show a number of seconds in: the largest of
 * `units` that divides it exactly ("5400" is 90 minutes, not 1.5 hours), else
 * the smallest of them, with a fractional amount.
 */
export const splitDuration = (
  seconds: number,
  units: readonly DurationUnit[] = UNITS_ASCENDING,
): { amount: number; unit: DurationUnit } => {
  const ascending = UNITS_ASCENDING.filter((unit) => units.includes(unit));
  const candidates = ascending.length ? ascending : UNITS_ASCENDING;
  const unit =
    [...candidates]
      .reverse()
      .find((item) => seconds % UNIT_SECONDS[item] === 0) ?? candidates[0];
  return { amount: seconds / UNIT_SECONDS[unit], unit };
};

/**
 * Seconds in the API's form, in the largest unit that divides them exactly:
 * 14400 → "4h", 5400 → "90m", 0 → "0s". Empty for null or for what is not a
 * whole, non-negative number of seconds.
 */
export const formatDuration = (seconds: number | null | undefined): string => {
  if (
    seconds === null ||
    seconds === undefined ||
    !Number.isInteger(seconds) ||
    seconds < 0
  ) {
    return '';
  }
  if (seconds === 0) return '0s';
  const { amount, unit } = splitDuration(seconds);
  return `${amount}${unit}`;
};

/** The unit a suffixed value was written in ("60m" is minutes), if any. */
export const writtenUnit = (value: unknown): DurationUnit | undefined => {
  if (typeof value !== 'string') return undefined;
  const match = SUFFIXED.exec(value);
  return match ? (match[2] as DurationUnit) : undefined;
};
