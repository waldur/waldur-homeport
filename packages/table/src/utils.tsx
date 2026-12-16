import { DateTime } from 'luxon';
import {
  getDateLocale,
  LanguageUtilsService,
  translate,
} from 'waldur-i18n-runtime';
import { isEmptyValue, Tooltip } from 'waldur-ui';

import { DASH_ESCAPE_CODE } from './constants';
import { ExportData } from './exporters/types';
import { Column } from './types';

/** Stable identity for pin state. Optional-columns tables always set `id`;
 * plain tables fall back to the render index, which TableHeader and TableBody
 * share because both iterate the same visibleColumns array. */
export const getColumnPinKey = (column: Column, index: number): string =>
  column.id ?? 'column-' + index;

/** Brings the user's column order in line with the current column ids.
 * Ids no longer among the columns are dropped; the rest keep the order the
 * user gave them. A new id goes right after the id that precedes it in
 * `ids`, or first when nothing precedes it. Returns `positions` itself when
 * nothing changes. */
export const mergeColumnPositions = (
  positions: string[],
  ids: string[],
): string[] => {
  const current = new Set(ids);
  const merged = positions.filter((id) => current.has(id));
  const placed = new Set(merged);
  ids.forEach((id, index) => {
    if (placed.has(id)) return;
    // Every id before this one has been placed already, so the predecessor
    // is in `merged` whenever there is one.
    const at = index === 0 ? 0 : merged.indexOf(ids[index - 1]) + 1;
    merged.splice(at, 0, id);
    placed.add(id);
  });
  return merged.length === positions.length &&
    merged.every((id, index) => id === positions[index])
    ? positions
    : merged;
};

/** Resolves the ordered list of visible columns for TableHeader and TableBody. */
export const resolveVisibleColumns = (
  columns: Column[],
  columnPositions: string[],
  hasOptionalColumns?: boolean,
): Column[] => {
  if (!hasOptionalColumns) {
    return columns.filter((column) => column.visible ?? true);
  }
  const columnMap = columns.reduce<Record<string, Column>>(
    (result, column) => ({ ...result, [column.id]: column }),
    {},
  );
  return columnPositions
    .filter((id) => columnMap[id] && (columnMap[id].visible ?? true))
    .map((id) => columnMap[id]);
};

/** Walks header cells in DOM order and derives the sticky insets of each
 * pinned column. Each pinned cell gets BOTH a `left` (sum of the widths of
 * pinned cells before it) and a `right` (sum of the widths of pinned cells
 * after it, plus `endBase` — the width of the right-pinned actions column).
 * With both insets set, a sticky cell clamps to the left edge when scrolled
 * past, clamps to the right edge while its natural position is off-screen,
 * and sits naturally in between — so a pinned column is always visible. */
export const computePinnedOffsets = (
  cells: Array<{ key: string; width: number }>,
  pinnedKeys: string[],
  endBase = 0,
): Record<string, { left: number; right: number }> => {
  const pinnedCells = cells.filter((cell) => pinnedKeys.includes(cell.key));
  const totalWidth = pinnedCells.reduce((sum, cell) => sum + cell.width, 0);
  const offsets: Record<string, { left: number; right: number }> = {};
  let acc = 0;
  pinnedCells.forEach((cell) => {
    offsets[cell.key] = {
      left: acc,
      right: endBase + (totalWidth - acc - cell.width),
    };
    acc += cell.width;
  });
  return offsets;
};

/** Derives which pinned cells are currently stuck to an edge of the scrollport
 * and therefore cast a floating shadow: the deepest cell stuck at the left
 * edge shadows its right side ('end'), the first cell stuck at the right edge
 * shadows its left side ('start') — marking the boundaries where unpinned
 * content slides under the floating group. `x` is the cell's natural offset
 * within the table. */
export const computePinnedShadows = (
  cells: Array<{
    key: string;
    x: number;
    width: number;
    left: number;
    right: number;
  }>,
  scrollLeft: number,
  viewportWidth: number,
): Record<string, 'start' | 'end'> => {
  const TOLERANCE = 2;
  let lastLeftStuck: string | null = null;
  let firstRightStuck: string | null = null;
  cells.forEach((cell) => {
    if (cell.x < scrollLeft + cell.left - TOLERANCE) {
      lastLeftStuck = cell.key;
    }
    if (
      !firstRightStuck &&
      cell.x + cell.width > scrollLeft + viewportWidth - cell.right + TOLERANCE
    ) {
      firstRightStuck = cell.key;
    }
  });
  const shadows: Record<string, 'start' | 'end'> = {};
  if (lastLeftStuck) {
    shadows[lastLeftStuck] = 'end';
  }
  if (firstRightStuck && !(firstRightStuck in shadows)) {
    shadows[firstRightStuck] = 'start';
  }
  return shadows;
};

/**
 * The key a row's expanded state is kept under. A table whose rows are
 * keyed by another field (`rowKey`, e.g. a job ID) keeps a row expanded by
 * that, not by its position, which moves when a new row comes in on top.
 */
export const getId = (row, index, rowKey?: string) => {
  if (rowKey && row[rowKey] != null) {
    return row[rowKey];
  }
  if (row.uuid) {
    return row.uuid;
  } else if (row.pk) {
    return row.pk;
  }
  return index;
};

export const formatLongText = (value) =>
  value && value.length > 100 ? (
    <Tooltip label={value}>
      <span className="ellipsis inline-block w-37.5">{value}</span>
    </Tooltip>
  ) : (
    value
  );

/**
 * The field, or a dash when it is missing (see `isEmptyValue`). `0` shows.
 * `false` and `NaN` read as missing too: `cond && value` and a failed parse
 * produce them.
 */
export const renderFieldOrDash = (field) =>
  isEmptyValue(field) || field === false || Number.isNaN(field)
    ? DASH_ESCAPE_CODE
    : field;

/** Languages that write every noun with a capital letter. */
const NOUN_CAPITALIZING_LANGUAGES = ['de'];

/**
 * A table's name as it goes into a sentence such as "No {verboseName} found":
 * lowercased, except in a language that capitalizes nouns, where lowercasing
 * would misspell it ("Keine projekte gefunden").
 */
export const nameInSentence = (name: string) => {
  const code = LanguageUtilsService.getCurrentLanguage()?.code ?? '';
  const language = code.split(/[-_]/)[0].toLowerCase();
  return NOUN_CAPITALIZING_LANGUAGES.includes(language)
    ? name
    : name.toLowerCase();
};

export function getNoResultMessage({ query, verboseName, customEmpty = null }) {
  const context = {
    verboseName: nameInSentence(String(verboseName || translate('Items'))),
    query: query,
  };
  if (query) {
    return translate(
      'Your search "{query}" did not match any {verboseName}.',
      context,
    );
  } else {
    return customEmpty || translate('There are no {verboseName} yet.', context);
  }
}

export function getNoResultTitle({ verboseName, hasFilter = false }) {
  const context = {
    verboseName: nameInSentence(String(verboseName || translate('Items'))),
  };
  if (hasFilter) {
    return translate(
      'No {verboseName} found matching current filters',
      context,
    );
  }
  return translate('No {verboseName} found', context);
}

/** Now, as the app writes a date and time: 26 Feb 2027, 14:00. The name a
 * saved filter gets when the user gives none. */
export const formatNow = () =>
  DateTime.now().toLocaleString(DateTime.DATETIME_MED, {
    locale: getDateLocale(),
  });

/** Where a table's saved filters are stored. Homeport and every micro-app
 * share one origin and this key, so a filter saved in one shows up in the
 * others on the same table id. Changing the format loses everyone's saved
 * filters unless each app ships a migration. Pinned by
 * TableFilterService.test.ts. */
export const getSavedFiltersKey = (table: string, formId: string) =>
  `waldur/table/filters/${table}/${formId}`;

export const getSimpleExportData = <T = any,>(
  columns: Column<T>[],
  rows: T[],
): ExportData => {
  const fields = columns
    .filter((column) => column.export !== false)
    .map((column) => column.exportTitle || (column.title as string));
  const data = (rows || []).map((row) =>
    columns
      .filter((column) => column.export !== false)
      .map((column) => {
        if (typeof column.export === 'function') {
          return (column.export as any)(row);
        } else if (typeof column.export === 'string') {
          return row[column.export];
        } else if (column.export === true || column.export === undefined) {
          return (
            (column.id && row[column.id]) ||
            (column.orderField && row[column.orderField])
          );
        }
        return '';
      }),
  );
  return { fields, data } as ExportData;
};
