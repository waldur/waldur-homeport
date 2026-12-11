import { translate } from 'waldur-i18n-runtime';

/**
 * The rules a repeating group holds its rows to across rows, as the backend
 * keeps them on the group: `column_totals` limits the sum of a number
 * question of the group, `unique_columns` names questions whose answers
 * differ from row to row. Both name the group's questions by UUID.
 */
interface ColumnTotalRule {
  question: string;
  max: number;
  exact?: boolean;
}

export interface GroupColumnRules {
  column_totals?: ColumnTotalRule[] | null;
  unique_columns?: string[] | null;
}

/** A question of the group, as the rules need it. */
export interface RuleColumn {
  uuid: string;
  description: string;
  question_type: string;
}

type Row = Record<string, unknown>;

/** The questions whose answers may be held to differ from row to row: those
 * whose answers compare as values (the backend's UNIQUE_COLUMN_TYPES). */
export const UNIQUE_COLUMN_TYPES = [
  'single_select',
  'multi_select',
  'text_input',
  'number',
  'date',
  'year',
  'email',
  'url',
  'country',
  'phone_number',
];

/** `value` as a UUID in hex, or undefined when it is not one. */
export const toHexUuid = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const hex = value.replace(/-/g, '').toLowerCase();
  return /^[0-9a-f]{32}$/.test(hex) ? hex : undefined;
};

const isBlankCell = (value: unknown) =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** The answered cells of `column`, as [row number, value]. */
const columnCells = (rows: unknown, column: RuleColumn) => {
  const hex = toHexUuid(column.uuid) ?? column.uuid;
  const cells: Array<[number, unknown]> = [];
  if (!Array.isArray(rows)) return cells;
  rows.forEach((row, index) => {
    if (!row || typeof row !== 'object') return;
    Object.entries(row as Row).forEach(([key, value]) => {
      if ((toHexUuid(key) ?? key) === hex && !isBlankCell(value)) {
        cells.push([index + 1, value]);
      }
    });
  });
  return cells;
};

const toFiniteNumber = (value: unknown): number | undefined => {
  if (typeof value === 'boolean') return undefined;
  if (typeof value === 'string' && !value.trim()) return undefined;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : undefined;
};

/** A decimal as an integer and a power of ten: '33.3' is [333n, 1]. The
 * sum is exact, as the backend's Decimal sum is, where floats would round
 * 3 × 33.33333333333333 up to 100. */
type Scaled = [bigint, number];

const DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i;

const toScaled = (value: unknown): Scaled | undefined => {
  if (toFiniteNumber(value) === undefined) return undefined;
  const text = typeof value === 'string' ? value.trim() : String(value);
  const match = DECIMAL.exec(text);
  if (!match || !(match[2] || match[3])) return undefined;
  const fraction = match[3] || '';
  let digits = BigInt((match[2] || '') + fraction || '0');
  let scale = fraction.length - Number(match[4] || 0);
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return [match[1] === '-' ? -digits : digits, scale];
};

const rescale = ([digits, scale]: Scaled, to: number) =>
  digits * 10n ** BigInt(to - scale);

const addScaled = (a: Scaled, b: Scaled): Scaled => {
  const scale = Math.max(a[1], b[1]);
  return [rescale(a, scale) + rescale(b, scale), scale];
};

const compareScaled = (a: Scaled, b: Scaled) => {
  const scale = Math.max(a[1], b[1]);
  const difference = rescale(a, scale) - rescale(b, scale);
  return difference > 0n ? 1 : difference < 0n ? -1 : 0;
};

/** A decimal as a person writes it: 140, 33.5, never 33.50. */
const formatScaled = ([digits, scale]: Scaled) => {
  const negative = digits < 0n;
  const text = (negative ? -digits : digits)
    .toString()
    .padStart(scale + 1, '0');
  const whole = text.slice(0, text.length - scale);
  const fraction = text.slice(text.length - scale).replace(/0+$/, '');
  return (negative ? '-' : '') + whole + (fraction ? `.${fraction}` : '');
};

const sumColumn = (rows: unknown, column: RuleColumn): Scaled =>
  columnCells(rows, column).reduce<Scaled>(
    (sum, [, value]) => {
      const scaled = toScaled(value);
      return scaled ? addScaled(sum, scaled) : sum;
    },
    [0n, 0],
  );

/** The sum of a number column over the rows, as a person writes it; a cell
 * that is not a number is left out, as the backend leaves it out (and
 * refuses it on its own). */
export const columnTotal = (rows: unknown, column: RuleColumn): string =>
  formatScaled(sumColumn(rows, column));

/**
 * The group's rules on the questions it shows (`columns`): a total only on a
 * number question with a finite limit, a unique column only on a question
 * whose answers compare. A rule on a question that is no longer one of them
 * is left out, as the backend leaves it out.
 */
export const getColumnRules = (
  rules: GroupColumnRules,
  columns: RuleColumn[],
) => {
  const byHex = new Map(
    columns.map((column) => [toHexUuid(column.uuid) ?? column.uuid, column]),
  );
  const find = (reference: unknown) => byHex.get(toHexUuid(reference));
  const totals = (rules.column_totals || []).flatMap((rule) => {
    const column = rule && find(rule.question);
    const max = rule ? toScaled(rule.max) : undefined;
    return column && column.question_type === 'number' && max !== undefined
      ? [{ column, max, exact: Boolean(rule.exact) }]
      : [];
  });
  const unique = (rules.unique_columns || []).flatMap((reference) => {
    const column = find(reference);
    return column && UNIQUE_COLUMN_TYPES.includes(column.question_type)
      ? [column]
      : [];
  });
  return { totals, unique };
};

export interface ColumnTotalState {
  column: RuleColumn;
  /** The sum and the limit, as a person writes them. */
  total: string;
  max: string;
  exact: boolean;
  /** The rows add up to more than max: saving is refused. */
  over: boolean;
  /** An exact total the rows do not meet: a draft may, submitting not. */
  short: boolean;
}

/** Each totalled column's running total against its limit. */
export const getColumnTotals = (
  rules: GroupColumnRules,
  columns: RuleColumn[],
  rows: unknown,
): ColumnTotalState[] =>
  getColumnRules(rules, columns).totals.map(({ column, max, exact }) => {
    const total = sumColumn(rows, column);
    const comparison = compareScaled(total, max);
    return {
      column,
      total: formatScaled(total),
      max: formatScaled(max),
      exact,
      over: comparison > 0,
      short: exact && comparison < 0,
    };
  });

// What Python's str.split() splits on beyond JavaScript's \s: the
// information separators and NEL, control characters on purpose.
// eslint-disable-next-line no-control-regex
const WHITESPACE = /[\s\x1c-\x1f\x85]+/;

/** Text as the backend compares it: NFKC, case-folded (lower case, with
 * the folds lower case lacks: ß and ẞ are ss, final ς is σ; ı stays ı,
 * as in Python), runs of whitespace as one space. */
const normalizeText = (value: string) =>
  value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ς/g, 'σ')
    .split(WHITESPACE)
    .filter(Boolean)
    .join(' ');

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

/** The day a date answer names, or undefined when it names none. */
const toDay = (value: string): string | undefined => {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? undefined
    : `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/**
 * An answer to a question of `questionType` as a key that is the same for
 * the same answer written differently, as the backend compares them: options
 * by their UUIDs in hex (one alone or in a list alike), a number by its
 * value, a date by the day it names, text in NFKC without case or runs of
 * spaces.
 */
export const comparableAnswer = (
  questionType: string,
  value: unknown,
): string => {
  if (questionType === 'single_select' || questionType === 'multi_select') {
    const values = Array.isArray(value) ? value : [value];
    const keys = new Set(values.map((v) => toHexUuid(v) ?? String(v)));
    return `options:${[...keys].sort().join(',')}`;
  }
  if (questionType === 'number' || questionType === 'year') {
    // Exactly, as Decimal compares: 1.0 is 1, 0.30000000000000001 is not 0.3.
    const number = toScaled(value);
    if (number !== undefined) return `number:${formatScaled(number)}`;
  }
  if (questionType === 'date' && typeof value === 'string') {
    const day = toDay(value);
    if (day) return `date:${day}`;
  }
  if (typeof value === 'string') return `text:${normalizeText(value)}`;
  return `text:${String(value)}`;
};

export interface DuplicateCell {
  column: RuleColumn;
  /** The row whose answer repeats an earlier row's, numbered from 1. */
  row: number;
  /** The first row with that answer. */
  first: number;
}

/** Every cell of a unique column whose answer an earlier row already gave. */
export const findDuplicateCells = (
  rules: GroupColumnRules,
  columns: RuleColumn[],
  rows: unknown,
): DuplicateCell[] =>
  getColumnRules(rules, columns).unique.flatMap((column) => {
    const seen = new Map<string, number>();
    const duplicates: DuplicateCell[] = [];
    columnCells(rows, column).forEach(([row, value]) => {
      const key = comparableAnswer(column.question_type, value);
      const first = seen.get(key);
      if (first === undefined) {
        seen.set(key, row);
      } else {
        duplicates.push({ column, row, first });
      }
    });
    return duplicates;
  });

export const totalAboveMaxMessage = (state: ColumnTotalState) =>
  translate(
    '“{question}” adds up to {total} over the rows; at most {max} is allowed.',
    {
      question: state.column.description,
      total: state.total,
      max: state.max,
    },
  );

export const duplicateMessage = (duplicate: DuplicateCell) =>
  translate(
    '“{question}” has the same answer in rows {first} and {row}; each row needs a different one.',
    {
      question: duplicate.column.description,
      first: duplicate.first,
      row: duplicate.row,
    },
  );

/**
 * Whether the rows keep the group's rules as submitting needs: no column
 * above its total, every exact total met, no answer repeated in a unique
 * column. A draft may fall short of an exact total; the rest the backend
 * refuses on save.
 */
/** Whether the rows break a rule the backend refuses on every save: a total
 * above its limit, or an answer repeated in a unique column. Falling short of
 * an exact total is not among them: a draft may. */
export const breaksColumnRules = (
  rules: GroupColumnRules,
  columns: RuleColumn[],
  rows: unknown,
) =>
  getColumnTotals(rules, columns, rows).some((state) => state.over) ||
  findDuplicateCells(rules, columns, rows).length > 0;

export const meetsColumnRules = (
  rules: GroupColumnRules,
  columns: RuleColumn[],
  rows: unknown,
) =>
  getColumnTotals(rules, columns, rows).every(
    (state) => !state.over && !state.short,
  ) && !findDuplicateCells(rules, columns, rows).length;
