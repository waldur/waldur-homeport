import classNames from 'classnames';
import { isEqual } from 'es-toolkit';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useStore } from 'react-redux';
import {
  TablePagination,
  usePageBreakpointDown,
  Card,
  CardContent,
  CardHeader,
} from 'waldur-ui';

import { restoreFilters } from './actions';
import { TableContent } from './components/content';
import { TableToolbar, TableToolbarActions } from './components/toolbar';
import { COLUMN_ACTIONS_KEY } from './constants';
import { TableProvider } from './context';
import { TableFacetsProvider } from './facets';
import { FilterContextProvider } from './FilterContextProvider';
import { HiddenActionsMessage } from './HiddenActionsMessage';
import { getTableState } from './selectors';
import { TableFilters } from './TableFilters';
import { TableFilterSheet } from './TableFilterSheet';
import { TableRefreshButton } from './TableRefreshButton';
import {
  Column,
  PinnedColumns,
  PinnedOffsets,
  TableProps,
  TablesRootState,
} from './types';
import {
  computePinnedOffsets,
  computePinnedShadows,
  mergeColumnPositions,
} from './utils';

const TABLE_DEFAULT_PROPS: Partial<TableProps> = {
  rows: [],
  columns: [],
  rowKey: 'uuid',
  hasQuery: false,
  hasPagination: true,
  hasActionBar: true,
  hasHeaders: true,
  cardBordered: true,
  hoverShadow: true,
  placeholderHasRetry: true,
};

interface TableInternalProps<RowType = any> extends TableProps<RowType> {
  filterPosition: TableProps['filterPosition'];
}

/** Height of the table's rows, leaving out the details of expanded rows. */
const measureCollapsed = (element: HTMLElement | null): number => {
  if (!element) return 0;
  let details = 0;
  element
    .querySelectorAll<HTMLElement>('[data-testid="expanded-row-cell"]')
    .forEach((cell) => {
      details += cell.closest('tr')?.offsetHeight ?? 0;
    });
  return Math.max(0, element.offsetHeight - details);
};

function TableInternal<RowType = any>(inputProps: TableInternalProps<RowType>) {
  // Apply default props
  const props = useMemo(
    () => ({ ...TABLE_DEFAULT_PROPS, ...inputProps }),
    [inputProps],
  );

  // Local state
  const [closedHiddenActionsMessage, setClosedHiddenActionsMessage] =
    useState(false);
  const [showFilterMenuToggle, setShowFilterMenuToggle] = useState(false);
  const [actionsFloating, setActionsFloating] = useState(false);
  const [pinnedOffsets, setPinnedOffsets] = useState<PinnedOffsets>({});
  const [pinnedShadows, setPinnedShadows] = useState<
    Record<string, 'start' | 'end'>
  >({});

  const pinnedColumnKeys = props.pinnedColumnKeys;

  // Geometry of the pinned header cells (natural x within the table, width,
  // sticky insets), captured at measurement time and read on scroll to derive
  // which cells are stuck to an edge.
  const pinnedCellsRef = useRef<
    Array<{
      key: string;
      x: number;
      width: number;
      left: number;
      right: number;
    }>
  >([]);

  // Refs
  const tableResponsiveRef = useRef<HTMLDivElement>(null);

  // Across a table's pages the body keeps the height of its tallest page, so
  // the pagination stays where it is instead of jumping up on a short last
  // page. A single page, or a new page size, starts over.
  const pageSize = props.pagination?.pageSize;
  const multiPage =
    props.hasPagination &&
    props.pagination?.resultCount > props.pagination?.pageSize;
  const [tallestPage, setTallestPage] = useState(0);
  useEffect(() => setTallestPage(0), [pageSize]);
  useLayoutEffect(() => {
    if (!multiPage) {
      if (tallestPage) setTallestPage(0);
      return;
    }
    // The floor is the tallest page of rows, not of rows opened to their
    // details: an expanded row would otherwise keep the table that tall
    // after it is collapsed, and push the pager down.
    const height = measureCollapsed(tableResponsiveRef.current);
    if (height > tallestPage) setTallestPage(height);
  });
  const prevPaginationRef = useRef(props.pagination);
  const prevQueryRef = useRef(props.query);
  const prevFiltersStorageRef = useRef(props.filtersStorage);
  const prevSortingRef = useRef(props.sorting);
  const isInitialMountRef = useRef(true);

  // Memoized values
  const hasRows = useMemo(
    () => props.rows && props.rows.length > 0,
    [props.rows],
  );

  // Callbacks
  const toggleFilterMenu = useCallback((show: boolean = null) => {
    setShowFilterMenuToggle((prev) => show ?? !prev);
  }, []);

  const handleHorizontalScroll = useCallback(
    (
      event:
        React.UIEvent<HTMLDivElement, UIEvent> | { target: HTMLDivElement },
    ) => {
      const responsiveEl = event.target as HTMLDivElement;
      const tableEl = responsiveEl?.querySelector('table');

      if (!responsiveEl || !tableEl) return;

      const responsiveWidth =
        responsiveEl.getBoundingClientRect()?.width || responsiveEl.clientWidth;
      const tableWidth =
        tableEl.getBoundingClientRect()?.width || responsiveEl.clientWidth;

      setActionsFloating(
        responsiveWidth + responsiveEl.scrollLeft < tableWidth - 4,
      );
      setPinnedShadows((prev) => {
        const next = computePinnedShadows(
          pinnedCellsRef.current,
          responsiveEl.scrollLeft,
          responsiveEl.clientWidth,
        );
        return isEqual(prev, next) ? prev : next;
      });
    },
    [],
  );

  // Debounced scroll handler
  const debouncedScrollHandler = useMemo(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    return (event: React.UIEvent<HTMLDivElement, UIEvent>) => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => handleHorizontalScroll(event), 10);
    };
  }, [handleHorizontalScroll]);

  // Measure rendered header cell widths to derive the sticky insets of pinned
  // columns. DOM order is the source of truth for column order. The first
  // `table` under the wrapper is this table itself (nested tables live inside
  // its tbody), and the direct-child scoping below keeps header cells of
  // nested tables — which may reuse the same column ids — out of the
  // measurement.
  const recomputePinnedOffsets = useCallback(() => {
    const tableEl = tableResponsiveRef.current?.querySelector('table');
    const headerCells = tableEl?.querySelectorAll<HTMLElement>(
      ':scope > thead > tr > *',
    );
    // Natural x = cumulative width of the preceding header cells. Computed
    // from widths rather than offsetLeft because a stuck sticky cell reports
    // its displaced position, which would corrupt the geometry.
    const cells: Array<{ key: string; x: number; width: number }> = [];
    let acc = 0;
    Array.from(headerCells || []).forEach((el) => {
      const width = el.getBoundingClientRect().width;
      if (el.dataset.pinKey) {
        cells.push({ key: el.dataset.pinKey, x: acc, width });
      }
      acc += width;
    });
    // Right-stuck pinned columns stack just before the right-pinned actions
    // column, so its width is the base of every `right` inset.
    const actionsTh = tableEl?.querySelector<HTMLElement>(
      ':scope > thead > tr > th[data-slot="header-actions"]',
    );
    const offsets = computePinnedOffsets(
      cells,
      pinnedColumnKeys || [],
      actionsTh ? actionsTh.getBoundingClientRect().width : 0,
    );
    pinnedCellsRef.current = cells
      .filter((cell) => offsets[cell.key])
      .map((cell) => ({ ...cell, ...offsets[cell.key] }));
    setPinnedOffsets((prev) => (isEqual(prev, offsets) ? prev : offsets));
    // Re-derive the stuck state and the actions column's edge from the fresh
    // geometry, so a too-wide table shows its edge before any scroll.
    if (tableResponsiveRef.current) {
      handleHorizontalScroll({ target: tableResponsiveRef.current });
    }
  }, [pinnedColumnKeys, handleHorizontalScroll]);

  useEffect(() => {
    recomputePinnedOffsets();
    const tableEl = tableResponsiveRef.current?.querySelector('table');
    if (!tableEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => recomputePinnedOffsets());
    observer.observe(tableEl);
    // A table at its minimum width stops resizing while its container narrows.
    observer.observe(tableResponsiveRef.current);
    return () => observer.disconnect();
  }, [
    recomputePinnedOffsets,
    props.rows,
    props.activeColumns,
    props.columnPositions,
    props.mode,
  ]);

  // Merged pin record consumed by header/body cells: key present = pinned;
  // the value marks the edge of the floating shadow (see PinnedColumns).
  // When data columns are stuck at the right edge they form one floating
  // group with the actions column — the group's left-boundary shadow (on its
  // leftmost cell) replaces the actions column's own shadow.
  const pinnedColumns = useMemo<PinnedColumns>(() => {
    const hasRightStuckGroup = Object.values(pinnedShadows).includes('start');
    const merged: PinnedColumns = {
      [COLUMN_ACTIONS_KEY]: actionsFloating && !hasRightStuckGroup,
    };
    Object.keys(pinnedOffsets).forEach((key) => {
      merged[key] = pinnedShadows[key] ?? false;
    });
    return merged;
  }, [actionsFloating, pinnedOffsets, pinnedShadows]);

  // Track whether we've applied the initial mode resolver
  const initialModeResolvedRef = useRef(false);

  // Lifecycle: componentDidMount equivalent
  useEffect(() => {
    if (props.initialMode && !props.initialModeResolver) {
      props.setDisplayMode(props.initialMode);
    }

    const doFetch = !props.initialPageSize && !props.initialSorting;

    if (props.initialPageSize) {
      props.updatePageSize(props.initialPageSize);
    }

    if (props.initialSorting) {
      props.sortList(props.initialSorting);
    }

    if (
      props.loading ||
      props.rows.length ||
      props.error ||
      !props.firstFetch
    ) {
      return;
    }

    if (doFetch) {
      props.fetch();
    }
  }, []);

  // Lifecycle: componentDidUpdate equivalent for pagination, query, filters, sorting
  useEffect(() => {
    // Skip initial mount
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    const prevPagination = prevPaginationRef.current;
    const prevQuery = prevQueryRef.current;
    const prevFiltersStorage = prevFiltersStorageRef.current;
    const prevSorting = prevSortingRef.current;

    // Update refs for next comparison
    prevPaginationRef.current = props.pagination;
    prevQueryRef.current = props.query;
    prevFiltersStorageRef.current = props.filtersStorage;
    prevSortingRef.current = props.sorting;

    if (prevPagination?.currentPage !== props.pagination?.currentPage) {
      props.fetch();
    } else if (prevPagination?.pageSize !== props.pagination?.pageSize) {
      props.resetPagination();
      props.fetch();
    } else if ((prevQuery || '') !== (props.query || '')) {
      // The search is in the query key: the key change fetches it. A fetch
      // here reloaded the key the query still held, the previous search.
      // The store resets the page with the search; this reset covers a
      // search passed to the table from outside the store. No search and
      // an empty one are the same search, as in the store.
      props.resetPagination();
    } else if (!isEqual(prevFiltersStorage, props.filtersStorage)) {
      props.resetPagination();
    } else if (prevSorting !== props.sorting && props.sorting?.loading) {
      props.fetch();
    }

    // Fire the scroll handler fn to check floating state of pinned columns
    if (tableResponsiveRef.current) {
      handleHorizontalScroll({ target: tableResponsiveRef.current });
    }
  }, [
    props.pagination,
    props.query,
    props.filtersStorage,
    props.sorting,
    props.fetch,
    props.resetPagination,
    handleHorizontalScroll,
  ]);

  // Auto-show filter bar when filters are loaded (e.g., from URL)
  useEffect(() => {
    if (props.filtersStorage?.length > 0 && !showFilterMenuToggle) {
      setShowFilterMenuToggle(true);
    }
  }, [props.filtersStorage?.length]);

  // Apply initialModeResolver after first data fetch
  useEffect(() => {
    if (
      props.initialModeResolver &&
      !initialModeResolvedRef.current &&
      props.pagination?.resultCount !== undefined &&
      !props.loading
    ) {
      const resolvedMode = props.initialModeResolver(
        props.pagination.resultCount,
      );
      props.setDisplayMode(resolvedMode);
      initialModeResolvedRef.current = true;
    }
  }, [
    props.initialModeResolver,
    props.pagination?.resultCount,
    props.loading,
    props.setDisplayMode,
  ]);

  // Lifecycle: componentWillUnmount equivalent
  useEffect(() => {
    return () => {
      props.resetSelection?.();
    };
  }, []);

  // Early return for hideIfEmpty
  if (props.hideIfEmpty && !hasRows) {
    return null;
  }

  // A grid of cards keeps the card's own top padding and header inset.
  const isGridTable = props.mode === 'grid' && Boolean(props.gridItem);

  return (
    <FilterContextProvider
      {...props}
      table={props.table}
      toggleFilterMenu={toggleFilterMenu}
    >
      <TableProvider
        {...props}
        toggleFilterMenu={toggleFilterMenu}
        showFilterMenuToggle={showFilterMenuToggle}
        pinnedColumns={pinnedColumns}
        pinnedOffsets={pinnedOffsets}
      >
        {/* Standalone header */}
        {props.standalone && (
          <div className="flex justify-between gap-3 mb-6 page-max-sm:mb-4">
            <div>
              <div className="flex items-center self-stretch gap-1.5">
                <h1 className="mb-0 text-2xl">
                  {props.title || props.alterTitle}
                </h1>
                {!props.hideRefresh && (
                  <TableRefreshButton
                    fetch={props.fetch}
                    loading={props.loading}
                  />
                )}
              </div>
              {Boolean(props.subtitle) && (
                <p
                  className={classNames(
                    'text-base font-normal block text-quaternary mb-0',
                    props.hideRefresh && 'mt-1.5',
                  )}
                >
                  {props.subtitle}
                </p>
              )}
            </div>
            {!props.standaloneActionsInTable && (
              <div className="hidden page-sm:flex gap-3">
                {props.tableActions}
              </div>
            )}
          </div>
        )}

        {/* Main card */}
        <Card
          variant="table"
          bordered={props.cardBordered}
          className={classNames(
            // Every header of a full-width card spans the card's edges and
            // insets its content instead: the toolbar, and the filter and
            // selection bars above the table. The --card-header-* hooks
            // don't inherit (card.css), so they are set on the headers.
            props.fullWidth &&
              'overflow-hidden max-sm:-mx-[15px] max-sm:rounded-none',
            props.fullWidth &&
              !isGridTable &&
              '[&>[data-slot=card-header]]:[--card-header-mx:0px] [&>[data-slot=card-header]]:[--card-header-px:var(--card-padding-x)] max-sm:[&>[data-slot=card-header]]:[--card-header-px:15px]',
            props.className,
          )}
          id={props.id}
          data-table-mode={isGridTable ? 'grid' : undefined}
        >
          {/* Toolbar (card header with title and actions) */}
          <TableToolbar />

          {/* Portals */}
          {Boolean(props.portal?.refresh) &&
            createPortal(
              <TableRefreshButton
                fetch={props.fetch}
                loading={props.loading}
              />,
              props.portal?.refresh,
            )}
          {Boolean(props.portal?.toolbar) &&
            createPortal(<TableToolbarActions />, props.portal.toolbar)}

          {/* Tabs */}
          {props.nav ? (
            <CardHeader
              data-table-tabs
              // With no toolbar above, the tabs keep the card's top padding,
              // as the toolbar's search does, instead of touching its edge.
              className="border-b border-b-secondary items-stretch py-0 first:pt-[var(--card-padding-y)] min-h-auto"
            >
              {props.nav}
            </CardHeader>
          ) : null}

          {/* Menu/Sidebar filters */}
          {props.filters
            ? (props.filterPosition === 'menu' ||
                (props.filterPosition === 'sidebar' &&
                  props.filtersStorage.length > 0)) && (
                <CardHeader
                  className={classNames(
                    'border-b border-b-secondary min-h-auto py-1.5',
                    {
                      hidden:
                        !showFilterMenuToggle &&
                        props.filterPosition === 'menu',
                    },
                  )}
                >
                  <TableFilters
                    table={props.table}
                    filtersStorage={props.filtersStorage}
                    filters={props.filters}
                    formId={props.formId}
                    renderFiltersDrawer={props.renderFiltersDrawer}
                    hideClearFilters={props.hideClearFilters}
                    filterPosition={props.filterPosition}
                    setFilter={props.setFilter}
                    applyFiltersFn={props.applyFiltersFn}
                    selectedSavedFilter={props.selectedSavedFilter}
                  />
                </CardHeader>
              )
            : null}

          {/* Hidden actions warning */}
          {!closedHiddenActionsMessage &&
            props.hasOptionalColumns &&
            props.activeColumns[COLUMN_ACTIONS_KEY] === false && (
              <CardHeader className="border-b border-b-secondary">
                <HiddenActionsMessage
                  toggleColumn={props.toggleColumn}
                  close={() => setClosedHiddenActionsMessage(true)}
                />
              </CardHeader>
            )}

          {/* Main content */}
          <CardContent
            className={classNames(
              // With neither toolbar nor tabs above, the column headers of a
              // bordered card keep its top padding instead of touching its
              // edge; a borderless table sits in a card or panel that already
              // pads it. A full-width table's header band runs to the card's
              // edges.
              props.fullWidth && !isGridTable
                ? 'pt-0 px-0'
                : classNames(
                    props.cardBordered
                      ? 'first:pt-[var(--card-padding-y)]'
                      : 'first:[--card-content-pt:0px]',
                    // In an expanded row with nothing above, the header band starts at
                    // the border.
                    'in-data-[slot=expanded-row-content]:first:pt-0 max-sm:in-data-[slot=expanded-row-content]:not-has-data-[slot=table-pagination]:pb-0',
                  ),
              // Nothing under the rows (no pager shown, no footer): the last
              // row ends the card. The pager hides itself on one short page.
              props.fullWidth &&
                !isGridTable &&
                !props.footer &&
                (!props.hasPagination ||
                  props.pagination.resultCount <=
                    Math.min(props.pagination.pageSize, 10)) &&
                'pb-0',
              props.bodyClassName,
            )}
          >
            {/* items-center is the fallback for Safari before 17.6, which drops
                items-center-safe; safe keeps a child wider than the screen
                at the left edge, in scroll reach. */}
            <div
              ref={tableResponsiveRef}
              data-slot="table-responsive"
              className="@container/table overflow-x-auto relative page-max-md:flex page-max-md:flex-col page-max-md:items-center page-max-md:items-center-safe in-[[data-slot=modal-content]]:border in-[[data-slot=modal-content]]:border-solid in-[[data-slot=modal-content]]:border-secondary in-[[data-slot=modal-content]]:rounded-lg"
              style={{ minHeight: tallestPage || props.minHeight || 300 }}
              onScroll={debouncedScrollHandler}
            >
              <TableContent />
            </div>
            {props.hasPagination && (
              <TablePagination
                {...props.pagination}
                hasRows={hasRows}
                showPageSizeSelector={props.showPageSizeSelector}
                updatePageSize={props.updatePageSize}
                gotoPage={props.gotoPage}
                className={classNames(
                  props.mode === 'grid' && '[--pagination-px:0px]',
                  props.fullWidth &&
                    '[--pagination-px:var(--card-padding-x)] max-sm:[--pagination-px:15px]',
                )}
              />
            )}
            {props.footer}
          </CardContent>
        </Card>
      </TableProvider>
    </FilterContextProvider>
  );
}

function Table<RowType = any>(props: TableProps<RowType>) {
  const {
    table,
    setFilter,
    fetch,
    filterPosition: originalFilterPosition,
    setFilterPosition,
    applyFilters,
    applyFiltersFn,
    hasOptionalColumns,
    columns,
    toggleColumn,
    activeColumns,
    rowActions,
    initColumnPositions,
    columnPositions,
  } = props;

  const isSm = usePageBreakpointDown('sm');

  const filterPosition =
    isSm && originalFilterPosition === 'menu'
      ? 'sidebar'
      : originalFilterPosition;

  // Initialize filter position
  useEffect(() => {
    setFilterPosition(originalFilterPosition);
  }, []);

  // Initialize filters
  useEffect(() => {
    if (applyFiltersFn) {
      applyFiltersFn(true);
    }
  }, [applyFiltersFn]);

  // Fetch when filters are applied
  useEffect(() => {
    if (filterPosition === 'header' || applyFilters) {
      fetch();
    }
  }, [fetch, filterPosition, applyFilters]);

  // Both column initialisations follow the set of column ids, not only the
  // mount: a column can join `columns` later (a feature flag that resolves
  // late, columns built from data that loads after the first render). They
  // are keyed on this string because `columns` is often a new array on every
  // render while its ids stay the same.
  const columnIdsKey = JSON.stringify(columns?.map((column) => column.id));
  const hasRowActions = Boolean(rowActions);

  // Initialize optional columns. Only a column that was not among the
  // columns the last time gets its default; one the user has already shown
  // or hidden keeps that choice when another column comes or goes.
  const initialisedColumns = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!columns?.length || !hasOptionalColumns) {
      return;
    }
    const previous = initialisedColumns.current;
    const current = new Set<string>();
    columns.forEach((column) => {
      current.add(column.id);
      if (!previous.has(column.id)) {
        toggleColumn(column.id, column, !column.optional);
      }
    });
    if (hasRowActions) {
      current.add(COLUMN_ACTIONS_KEY);
      if (!previous.has(COLUMN_ACTIONS_KEY)) {
        toggleColumn(COLUMN_ACTIONS_KEY, { keys: [] }, true);
      }
    }
    initialisedColumns.current = current;
  }, [columnIdsKey, hasOptionalColumns, hasRowActions]);

  // Refetch when columns are added
  const prevActiveCols = useRef<string[]>([]);
  useEffect(() => {
    const currentKeys = Object.entries(activeColumns)
      .filter(([, v]) => Boolean(v))
      .map(([key]) => key);
    const isSubset = currentKeys.every((k) =>
      prevActiveCols.current.includes(k),
    );

    if (!isSubset) {
      fetch();
      prevActiveCols.current = currentKeys;
    }
  }, [activeColumns, fetch]);

  // Initialize column positions: in `columns` order on mount, as before.
  // Later, merge the current ids into the order the user has made, so a
  // reordered table keeps its order, a new column takes its place from
  // `columns`, and a removed one leaves the positions. The positions are
  // read through a ref so that dragging a column does not run this again.
  const columnPositionsRef = useRef(columnPositions);
  columnPositionsRef.current = columnPositions;
  const positionsInitialised = useRef(false);
  useEffect(() => {
    if (!columns?.length) {
      return;
    }
    const ids = columns.map((column) => column.id);
    const current = columnPositionsRef.current ?? [];
    const next = positionsInitialised.current
      ? mergeColumnPositions(current, ids)
      : ids;
    positionsInitialised.current = true;
    if (next !== current) {
      // Until the next render brings the new positions in, this is what
      // they are, should the effect run again first (StrictMode does).
      columnPositionsRef.current = next;
      initColumnPositions(next);
    }
  }, [columnIdsKey]);

  // The narrow-viewport filter panel belongs to the table, so it opens the
  // same way in any app, inside a drawer or not. Its fields change the
  // table's filters as they are edited, so the filters it opened with are
  // kept, and put back unless the panel is closed with Apply.
  const dispatch = useDispatch();
  const store = useStore<TablesRootState>();
  const [filterPanel, setFilterPanel] = useState<{
    filters: JSX.Element;
    formId?: string;
  } | null>(null);
  const openedWith = useRef<ReturnType<ReturnType<typeof getTableState>>>();
  const openFiltersDrawer = useCallback(
    (filters: JSX.Element, formId?: string) => {
      openedWith.current = getTableState(table)(store.getState());
      applyFiltersFn?.(false);
      setFilterPanel({ filters, formId });
    },
    [applyFiltersFn, store, table],
  );
  const cancelFilterPanel = useCallback(() => {
    const { filtersStorage, selectedSavedFilter } = openedWith.current;
    dispatch(restoreFilters(table, filtersStorage, selectedSavedFilter));
    setFilterPanel(null);
  }, [dispatch, table]);
  const applyFilterPanel = useCallback(() => {
    applyFiltersFn?.(true);
    setFilterPanel(null);
  }, [applyFiltersFn]);

  return (
    <>
      <TableInternal
        {...props}
        filterPosition={filterPosition}
        openFiltersDrawer={openFiltersDrawer}
      />
      <TableFilterSheet
        panel={filterPanel}
        onCancel={cancelFilterPanel}
        onApply={applyFilterPanel}
        table={table}
        setFilter={setFilter}
      />
    </>
  );
}

/**
 * Public columns prop. Feature-gated columns are commonly declared inline as
 * `condition && { title, render }`, which yields a falsy entry when the
 * condition is off. Allow those here so call sites are type-safe without an
 * explicit `.filter(Boolean)`.
 */
export type TableColumns<RowType = any> = Array<
  Column<RowType> | false | null | undefined
>;

export type TableLoaderProps<RowType = any> = Omit<
  TableProps<RowType>,
  'columns'
> & {
  columns?: TableColumns<RowType>;
};

export default function BaseTable<RowType = any>({
  columns,
  ...props
}: TableLoaderProps<RowType>) {
  // Drop falsy entries centrally. The header renders a <th> for every column
  // while the body skips columns without a render function, so a leftover
  // falsy entry desyncs the two and shifts every subsequent column.
  const filteredColumns = useMemo(
    () => (columns ?? []).filter(Boolean) as Array<Column<RowType>>,
    [columns],
  );
  return (
    <TableFacetsProvider value={props.facets}>
      <Table {...(props as TableProps<RowType>)} columns={filteredColumns} />
    </TableFacetsProvider>
  );
}
