import { FieldValidator } from 'final-form';
import React, { ComponentType, ReactNode } from 'react';
import { Fetcher, FetcherOptions, TableRequest } from 'waldur-api-client';
import type { TabCountProps } from 'waldur-ui';

import type { ExportFormat } from './exporters/types';
import type { TableFacetsOptions, TableFacetsSource } from './facets';
import { TableFiltersGroup } from './TableFilterService';

export type { Fetcher, FetcherOptions, TableRequest };

/** Every table's state, keyed by table id. */
export type TablesState = Record<string, TableState>;

/** The slice of an app's Redux state that tables read: `tables`, at the root. */
export interface TablesRootState {
  tables: TablesState;
}

export interface TableOptionsType<RowType = any> {
  table: string;
  fetchData: Fetcher<RowType>;
  onFetch?: (rows: RowType[], totalCount: number, firstFetch: boolean) => void;
  onApplyFilter?: (filters: FilterItem[], firstFetch: boolean) => void;
  staleTime?: number;
  /**
   * How a failed fetch is retried before the error view shows; the app default
   * retries a server error three times, several seconds of spinner. Pass
   * `retryServerErrors(n)` to keep the 4xx exclusion with a lower limit.
   */
  retry?: boolean | ((failureCount: number, error: any) => boolean);
  /**
   * Query meta; `OWN_ERROR_STATE` keeps the global error handler from
   * redirecting, since the table renders its own error view.
   */
  meta?: Record<string, unknown>;
  queryField?: string;
  exportFields?: string[] | ((props: any) => string[]);
  exportKeys?: string[];
  exportData?: (rows: RowType[], props: any) => string[][];
  exportRow?: (row: RowType, props: any) => string[];
  /** The title and file name of the table's exports; the table's id
   * otherwise. */
  exportTitle?: string;
  filter?;
  mandatoryFields?: string[];
  initialFilters?: Record<string, any>;
  syncFiltersToURL?: boolean;
  /**
   * The list endpoint's `facets` action. Filters with a `facet` prop then
   * offer only the values that still have rows. Memoize it, like `filter`.
   */
  facets?: TableFacetsOptions;
}

export interface Column<RowType = any> {
  id?: string;
  title: ReactNode;
  /** `meta` is placed in the header in front of the column name. */
  meta?: ReactNode;
  render: React.ComponentType<{ row: RowType }>;
  className?: string;
  headerClassName?: string;
  orderField?: string;
  visible?: boolean;
  copyField?: (row: RowType) => string | number;
  /** The keys that are required for optional columns to be fetched. */
  keys?: Array<keyof RowType>;
  optional?: boolean;
  filter?: string;
  /** Enable it so that a filter icon appears on the row when hovering. By clicking on it, the filter defined here will be added. */
  inlineFilter?: (row: RowType) => any;
  export?: keyof RowType | boolean | ((row: RowType) => string | number);
  exportTitle?: string;
  exportKeys?: string[];
  disabledClick?: boolean;
  ellipsis?: boolean;
  /** In px or % */
  width?: string;
  /**
   * Render this column's cells as row headers (`<th scope="row">`), so a
   * screen reader announces the row's name with every other cell of it.
   */
  rowHeader?: boolean;
}

export type DisplayMode = 'table' | 'grid';

/**
 * The status a row carries, painted as a tint from the status matrix:
 * `danger` for an overdue or failed row, `warning` for one that needs
 * attention, `success` for one just saved, `neutral` for one out of play.
 */
export type RowVariant = 'danger' | 'warning' | 'success' | 'neutral';

export type FilterPosition = 'menu' | 'sidebar' | 'header';

/** Key present = column is pinned. For the actions column the value is the
 * classic is-floating boolean. For data columns the value carries the edge of
 * the floating shadow: 'end' while the cell is stuck at the left edge (content
 * slides under its right side), 'start' while stuck at the right edge. */
export type PinnedColumns = Record<string, boolean | 'start' | 'end'>;

/** Sticky insets (px) per pinned column key. `left` pins the column at the
 * left edge when scrolled past it; `right` pins it at the right edge (before
 * the actions column) while its natural position is off-screen. */
export type PinnedOffsets = Record<string, { left: number; right: number }>;

export interface Pagination {
  resultCount: number;
  /** resultCount is a cap, not the total: there are more rows than it. */
  resultCountCapped?: boolean;
  currentPage: number;
  pageSize: number;
}

export interface FilterItem {
  label: string | null;
  name: string;
  value: any;
  component?: () => JSX.Element;
}

export interface TableState {
  loading?: boolean;
  error?: any;
  mode?: DisplayMode;
  pagination?: Pagination;
  query?: string;
  sorting?: SortingState;
  filterPosition?: FilterPosition;
  filtersStorage?: FilterItem[];
  /** Names of the filter fields actually rendered by this table (each leaf
   * filter self-registers via `withTableFilter`). Used to scope URL-restored
   * filters to fields this table actually owns, so unrelated global URL params
   * (e.g. the workspace `organization`/`project` selector) are not absorbed as
   * phantom filters. */
  registeredFilterNames?: string[];
  savedFilters?: TableFiltersGroup[];
  selectedSavedFilter?: TableFiltersGroup;
  /** Don't apply the filters at first (let's set it `false`), because the filters are empty and the request will be invalid. \
   * Therefore, in the next renders, this variable will be changed to `true` to read the actual filters. */
  applyFilters?: boolean;
  toggled?: Record<string, boolean>;
  selectedRows?: any[];
  firstFetch?: boolean;
  activeColumns: Record<string, string[] | false>;
  columnPositions: string[];
  /** Ids of columns pinned (sticky) to the left edge. Session-only. */
  pinnedColumnKeys?: string[];
}

export interface Sorting {
  field: string;
  mode: undefined | 'asc' | 'desc';
}

interface SortingState extends Sorting {
  loading?: boolean;
}

export type DropdownActionItemType<T = any> = React.ComponentType<
  {
    row?: T;
    refetch?(): void;
    as?: React.ComponentType;
  } & Record<string, any>
>;

export type TableWithPortal<T = {}> = {
  portal: TablePortal;
  activeTab?: string;
} & T;

/** `count`, `countVariant` and `countLabel` draw a count after the title. */
export interface TableTab extends TabCountProps {
  key: string;
  title: ReactNode;
  /** A count badge after the title. `undefined` shows no badge. */
  count?: number;
  state?: string;
  params?: Record<string, any>;
  component?: ComponentType<any>;
  /** Mark this tab as default when no other tab matches */
  default?: boolean;
  /**
   * Local-state mode: when set, clicking the tab calls this callback
   * instead of navigating via ui-router state.go(). Use together with
   * `active` so TableNav knows which tab to highlight without reading
   * URL params. Useful when multiple instances of the table coexist on
   * one page and a single URL param can't disambiguate them (e.g.
   * sub-tabs inside expandable rows).
   */
  onSelect?: (key: string) => void;
  /**
   * Local-state mode companion to `onSelect`: explicitly marks this tab
   * as the active one, overriding the default URL-based detection.
   */
  active?: boolean;
}

interface TablePortal {
  toolbar?: HTMLElement;
  refresh?: HTMLElement;
  additionalActions?: any;
}

export interface TableFullExport {
  label: string;
  description?: string;
  /**
   * The file it writes. CSV when left out, and then the dialog adds that it
   * covers every page; another format's description says what it holds.
   */
  format?: ExportFormat;
  /**
   * The formats the server can write it in, the first the default: the
   * dialog's format picker offers these when the full export is chosen, and
   * `download` is told which. Its description says what it holds, as with
   * `format`, which this replaces.
   */
  formats?: ExportFormat[];
  /** Shown when the download fails, in place of the table's own message. */
  errorMessage?: string;
  /** `query` is the table's search term; `signal` aborts the download;
   * `format` is the one picked from `formats`, or `format`, or CSV. */
  download(options: {
    query?: string;
    signal?: AbortSignal;
    format?: ExportFormat;
  }): Promise<void>;
}

export interface TableProps<RowType = any> extends TableState {
  table?: string;
  facets?: TableFacetsSource;
  rows: any[];
  rowKey?: string;
  fetch: (force?: boolean) => void;
  gotoPage?: (page: number) => void;
  hasQuery?: boolean;
  setQuery?: (query: string) => void;
  setFilter?: (item: FilterItem) => void;
  applyFiltersFn?: (apply: boolean) => void;
  setFilterPosition?: (filterPosition: FilterPosition) => void;
  columns?: Array<Column<RowType>>;
  setDisplayMode?: (mode: DisplayMode) => void;
  gridItem?: React.ComponentType<{ row: RowType }>;
  /** Tailwind classes for the grid container: columns per breakpoint
   * ("md:grid-cols-2 xl:grid-cols-3") and, optionally, a gap overriding gap-5. */
  gridClassName?: string;
  gridFixedWidth?: boolean;
  /** Opens the narrow-viewport filter panel; `BaseTable` supplies its own. */
  openFiltersDrawer?: (filters: React.ReactNode, formId?: string) => void;
  renderFiltersDrawer?: (filters: React.ReactNode, formId?: string) => void;
  dropdownActions?: ReactNode;
  dropdownActionsSize?: 'sm' | 'md' | 'lg';
  tableActions?: React.ReactNode;
  /** Rendered before the search box, e.g. a view picker. */
  beforeSearch?: React.ReactNode;
  verboseName?: string;
  className?: string;
  headerClassName?: string;
  titleClassName?: string;
  bodyClassName?: string;
  id?: string;
  rowClass?: (({ row }: { row: RowType }) => string) | string;
  /**
   * The status tint of a row. Prefer it to `rowClass` for "this row is
   * overdue / just saved / needs attention": a variant is checked by the
   * compiler and painted from the status matrix, where a class string is
   * neither. Return `undefined` for an ordinary row.
   */
  rowVariant?:
    (({ row }: { row: RowType }) => RowVariant | undefined) | RowVariant;
  /**
   * A full-width header row rendered above `row`, which opens a group of
   * the rows that follow it (a stage, a phase). Return null for a row that
   * does not open a group. The rows themselves stay in one list, so sorting,
   * expansion and row actions work as usual.
   */
  rowGroupHeader?: (args: {
    row: RowType;
    rowIndex: number;
    rows: RowType[];
  }) => React.ReactNode;
  /** Opt-in row-click handler; ignored when clicking inner buttons/links. */
  onRowClick?: (row: RowType) => void;
  hoverable?: boolean;
  hoverShadow?: { table?: boolean; grid?: boolean } | boolean;
  fullWidth?: boolean;
  minHeight?: number | 'auto';
  cardBordered?: boolean;
  equalColWidth?: boolean;
  showPageSizeSelector?: boolean;
  updatePageSize?: (size: number) => void;
  initialPageSize?: number;
  resetPagination?: () => void;
  hasPagination?: boolean;
  sortList?(sorting: Sorting): void;
  initialSorting?: Sorting;
  expandableRow?: React.ComponentType<{ row: RowType; fetch }>;
  expandableRowClassName?: string;
  /**
   * Rendered in each row's actions cell. Usually an inline arrow, which is
   * called as a render function (TableBody's RowActionsCell) so that a new
   * arrow on every parent render doesn't remount the cell and close an open
   * menu. Any hooks it calls therefore belong to that cell: don't switch
   * between two different hook-using components while the table is shown
   * (switching to `undefined`, which removes the cell, is fine).
   */
  rowActions?: React.ComponentType<{ row: RowType; fetch }>;
  toggleRow?(row: any): void;
  toggled?: Record<string, boolean>;
  enableExport?: boolean;
  /** A server-written export, offered in the dialog as a second choice of
   * content. For tables whose rows hold more than their columns show. */
  fullExport?: TableFullExport;
  /** Draw the Export as its icon alone, named by a tooltip: for a header
   * without room for the word. */
  exportIconOnly?: boolean;
  showExportInDropdown?: boolean;
  placeholderComponent?: React.ReactNode;
  placeholderActions?: React.ReactNode;
  placeholderHasRetry?: boolean;
  /** Prefered empty table message */
  emptyMessage?: React.ReactNode;
  filters?: JSX.Element;
  formId?: string;
  title?: React.ReactNode;
  alterTitle?: React.ReactNode;
  subtitle?: React.ReactNode;
  hasActionBar?: boolean;
  hasHeaders?: boolean;
  /** Router-driven tabs above the rows; homeport's `Table` renders them as
   * `nav`. A table without that wrapper passes `nav` itself. */
  tabs?: TableTab[];
  /** A tab bar shown above the rows, e.g. waldur-ui's `TabNav`. */
  nav?: ReactNode;
  enableMultiSelect?: boolean;
  multiSelectActions?: React.ComponentType<{ rows: RowType[]; refetch }>;
  selectRow?(row: RowType): void;
  selectAllRows?(rows: RowType[]): void;
  resetSelection?: () => void;
  filter?: Record<string, any>;
  fieldType?: 'checkbox' | 'radio';
  fieldName?: string;
  validate?: FieldValidator<any>;
  rowValidate?: (
    row: RowType,
    formValues: any,
  ) => string | string[] | undefined;
  footer?: React.ReactNode;
  /** If enabled, set `keys` and `id` for each column. Also pass the required keys separately. */
  hasOptionalColumns?: boolean;
  toggleColumn?(id, column, value?): void;
  initColumnPositions?(ids: string[]): void;
  swapColumns?(column1: string, column2: string): void;
  resetColumns?(): void;
  toggleColumnPin?(id: string): void;
  initialMode?: 'grid' | 'table';
  /** Function to determine initial display mode based on result count.
   * Called after first data fetch. Takes precedence over initialMode when provided. */
  initialModeResolver?: (resultCount: number) => DisplayMode;
  standalone?: boolean;
  standaloneActionsInTable?: boolean;
  hideClearFilters?: boolean;
  hideRefresh?: boolean;
  hideTitle?: boolean;
  hideIfEmpty?: boolean;
  hideExpandToggle?: boolean;
  portal?: TablePortal;
  /**
   * Function to determine if a row is expandable.
   * If not provided, all rows are considered expandable if expandableRow is set.
   */
  isRowExpandable?: (row: RowType) => boolean;
}
