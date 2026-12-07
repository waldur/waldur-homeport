import { XIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { createElement, useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  BaseButton,
  CardHeader,
  CardTitle,
  CardToolbar,
  titleCase,
  usePageBreakpointDown,
} from 'waldur-ui';

import { useTableContext } from '../../context';
import { TableButtons } from '../../TableButtons';
import { TableFilterButton } from '../../TableFilterButton';
import { TableQuery } from '../../TableQuery';
import { TableRefreshButton } from '../../TableRefreshButton';

/**
 * Renders the table actions section (multi-select, query, action buttons).
 * Used within the Card.Header toolbar area.
 *
 * @internal
 */
export function TableToolbarActions() {
  const {
    config,
    actions,
    query,
    slots,
    selectedRows,
    showTitle,
    showActionsColumn,
    showFilterMenuToggle,
    loading,
    portal,
    // Pass through all props needed by TableButtons
    rows,
    columns,
    activeColumns,
    columnPositions,
    mode,
    filter,
    filterPosition,
    filtersStorage,
  } = useTableContext();

  const isSm = usePageBreakpointDown('sm');

  // Handler for filter button click
  const onClickFilterButton = useCallback(
    (event: React.MouseEvent) => {
      if (filterPosition === 'sidebar') {
        actions.openFiltersDrawer(slots.filters, config.formId);
      } else if (showFilterMenuToggle) {
        // The filter row is open: the funnel hides it, as it shows it.
        actions.toggleFilterMenu(false);
      } else {
        // The filter row is hidden: show it in the same batch as the
        // Add-filter click below. Its popup anchors to the trigger inside the
        // row, and a trigger still under display:none when floating-ui reads
        // its rect anchors at the viewport origin, over the sidebar nav.
        actions.toggleFilterMenu(true);
        const parent: HTMLElement = event.currentTarget.closest(
          '[data-slot="card"][data-variant="table"]',
        );
        if (!parent) return;
        const addFilterButton =
          parent.querySelector<HTMLButtonElement>('[data-add-filter]');
        if (addFilterButton) {
          // Applied filters come back with the row; with none, the menu
          // to add one opens.
          if (!filtersStorage?.length) {
            addFilterButton.click();
            event.stopPropagation();
          }
        }
      }
    },
    [
      actions,
      slots.filters,
      filterPosition,
      showFilterMenuToggle,
      filtersStorage,
    ],
  );

  // Check if filter button should be shown next to search
  const showFilterButtonNextToSearch =
    !isSm && ['menu', 'sidebar'].includes(filterPosition) && slots.filters;

  return (
    <>
      {/* Multi-select actions */}
      {selectedRows?.length > 0 && slots.multiSelectActions && (
        <div className="order-1 flex justify-start flex-wrap whitespace-nowrap gap-3">
          <div className="flex items-center font-normal text-primary me-1.5">
            <BaseButton
              iconNode={<XIcon weight="bold" />}
              tooltip={translate('Clear selection')}
              onClick={actions.resetSelection}
              variant="text-secondary"
              className="me-1"
              size="sm"
            />
            <span>
              ({selectedRows?.length}) {translate('Selected')}
            </span>
          </div>
          {createElement(slots.multiSelectActions, {
            rows: selectedRows,
            refetch: () => {
              actions.fetch();
              actions.resetSelection();
            },
          })}
        </div>
      )}

      {/* Right side: search, filters and table actions */}
      {(config.hasQuery || showActionsColumn) && (
        <div
          className={classNames(
            'order-2 flex items-center',
            // In a tabbed card's header the toolbar shares the width with the
            // card title; let search and buttons wrap instead of overflowing.
            // Wrap only below sm for a standalone table.
            portal?.toolbar ? 'flex-wrap' : 'page-max-sm:flex-wrap',
            'whitespace-nowrap gap-3 page-max-sm:gap-y-6',
            // With a title, the title takes the free width, so the selection
            // bar sits beside the search instead of in the middle.
            showTitle ? 'ms-auto justify-end' : 'grow justify-between',
          )}
        >
          {config.hasQuery && (
            <div className="flex items-center gap-3 page-max-sm:w-full page-max-sm:order-last">
              {slots.beforeSearch}
              <div className="table-toolbar-search w-80 max-w-80 flex-none page-max-md:w-full page-max-md:max-w-full page-max-md:flex-auto">
                <TableQuery
                  query={query}
                  setQuery={actions.setQuery}
                  inputClassName="h-11"
                />
              </div>
              {config.hideTitle && !config.hideRefresh && !portal?.refresh && (
                <TableRefreshButton fetch={actions.fetch} loading={loading} />
              )}
              {/* Filter button next to search (only on larger screens) */}
              {showFilterButtonNextToSearch && (
                <TableFilterButton
                  onClick={onClickFilterButton}
                  hasFilter={!!filtersStorage?.length}
                  filterCount={filtersStorage?.length || 0}
                />
              )}
            </div>
          )}

          {showActionsColumn && (
            <div className="flex page-sm:justify-end page-max-sm:flex-wrap page-max-sm:w-full whitespace-nowrap gap-3 page-max-sm:gap-4 [@container_page_(width<352px)]:gap-2">
              <TableButtons
                table={config.table}
                rows={rows}
                columns={columns}
                activeColumns={activeColumns}
                columnPositions={columnPositions}
                toggleColumn={actions.toggleColumn}
                swapColumns={actions.swapColumns}
                initColumnPositions={actions.initColumnPositions}
                resetColumns={actions.resetColumns}
                hasOptionalColumns={config.hasOptionalColumns}
                enableExport={config.enableExport}
                fullExport={config.fullExport}
                showExportInDropdown={config.showExportInDropdown}
                dropdownActionsSize={config.dropdownActionsSize}
                gridItem={slots.gridItem}
                mode={mode}
                setDisplayMode={actions.setDisplayMode}
                filter={filter}
                filters={slots.filters}
                formId={config.formId}
                filterPosition={filterPosition}
                filtersStorage={filtersStorage}
                setFilter={actions.setFilter}
                applyFiltersFn={actions.applyFiltersFn}
                renderFiltersDrawer={actions.renderFiltersDrawer}
                openFiltersDrawer={actions.openFiltersDrawer}
                showFilterMenuToggle={showFilterMenuToggle}
                toggleFilterMenu={actions.toggleFilterMenu}
                tableActions={slots.tableActions}
                dropdownActions={slots.dropdownActions}
                enableMultiSelect={config.enableMultiSelect}
                multiSelectActions={slots.multiSelectActions}
                fetch={actions.fetch}
                standalone={config.standalone}
                standaloneActionsInTable={config.standaloneActionsInTable}
                renderFilterButton={isSm || !config.hasQuery}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** Whether the search and action rows render inside this toolbar. */
function useToolbarHasActions() {
  const { config, showActionsColumn, portal } = useTableContext();
  return !portal?.toolbar && (config.hasQuery || showActionsColumn);
}

/**
 * Renders the table title section.
 *
 * @internal
 */
export function TableToolbarTitle() {
  const { config, actions, display, showTitle, portal, loading } =
    useTableContext();
  const hasActions = useToolbarHasActions();

  if (!showTitle) {
    return null;
  }

  return (
    <div
      className={classNames(
        'grow order-0',
        // On a phone the actions wrap below the title; a divider separates them.
        hasActions &&
          'page-max-sm:basis-full page-max-sm:border-b page-max-sm:border-secondary page-max-sm:pb-3 page-max-sm:mb-3',
      )}
      data-testid="table-toolbar-title-container"
    >
      <CardTitle as="div" className="my-0 mr-0 leading-snug">
        {!config.hideTitle && (
          <div className="me-1.5">
            <span
              className={classNames('h3 leading-7', display.titleClassName)}
            >
              {display.title ||
                display.alterTitle ||
                (display.verboseName && titleCase(display.verboseName))}
            </span>
            {Boolean(display.subtitle) && (
              <small className="text-sm font-normal text-quaternary block mt-1 leading-5">
                {display.subtitle}
              </small>
            )}
          </div>
        )}
        {!config.hideRefresh && !portal?.refresh && (
          <TableRefreshButton fetch={actions.fetch} loading={loading} />
        )}
      </CardTitle>
    </div>
  );
}

/**
 * Main table toolbar component.
 * Renders the complete Card.Header with title and actions.
 *
 * @internal
 */
export function TableToolbar() {
  const { config, display, portal } = useTableContext();
  const hasActions = useToolbarHasActions();

  if (!config.hasActionBar) {
    return null;
  }

  return (
    <CardHeader
      className={classNames(
        'border-b border-b-secondary min-h-[77px]',
        hasActions && 'page-max-sm:pb-6',
        display.headerClassName,
      )}
      data-testid="table-toolbar"
    >
      <CardToolbar
        className={classNames(
          'my-[var(--card-toolbar-my)] flex flex-wrap items-center gap-3 w-full',
          hasActions && 'page-max-sm:mb-0',
        )}
      >
        <TableToolbarTitle />
        {!portal?.toolbar && <TableToolbarActions />}
      </CardToolbar>
    </CardHeader>
  );
}
