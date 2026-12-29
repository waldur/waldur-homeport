import { XIcon } from '@phosphor-icons/react';
import classNames from 'classnames';
import { createElement, useCallback, useState } from 'react';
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

import { TableHeaderMenu } from './TableHeaderMenu';
import { useTableButtonsProps } from './useTableButtonsProps';

/**
 * Renders the table actions section (multi-select, query, action buttons).
 * Used within the Card.Header toolbar area.
 *
 * @internal
 */
export function TableToolbarActions({
  phoneLayout,
  menuInRow,
  exportInMenu,
  onExportFitChange,
}: {
  /** On a phone: the labelled buttons that fit; the tools are in a ⋮. */
  phoneLayout?: boolean;
  /** No title row: the ⋮ ends the button row. */
  menuInRow?: boolean;
  exportInMenu?: boolean;
  onExportFitChange?(fits: boolean): void;
} = {}) {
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
    filterPosition,
    filtersStorage,
  } = useTableContext();
  const buttonsProps = useTableButtonsProps();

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

  // The selection bar. Without a title it takes the free space beside the
  // buttons, so the search and buttons already shown stay where they are.
  const selectionBar = selectedRows?.length > 0 && slots.multiSelectActions && (
    <div
      className={classNames(
        'flex justify-start flex-wrap whitespace-nowrap gap-3',
        showTitle ? 'order-1' : 'ms-auto',
      )}
    >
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
  );

  return (
    <>
      {(showTitle || !(config.hasQuery || showActionsColumn)) && selectionBar}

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
              {/* No title row: the ⋮ joins the search, as refresh does. */}
              {menuInRow && <TableHeaderMenu exportInMenu={exportInMenu} />}
              {/* Filter button next to search (only on larger screens) */}
              {showFilterButtonNextToSearch && (
                <TableFilterButton
                  onClick={onClickFilterButton}
                  hasFilter={!!filtersStorage?.length}
                  filterCount={filtersStorage?.length || 0}
                  size={config.dropdownActionsSize}
                />
              )}
            </div>
          )}

          {!showTitle && selectionBar}

          {showActionsColumn && (
            <div className="flex page-sm:justify-end page-max-sm:flex-wrap page-max-sm:w-full whitespace-nowrap gap-3 page-max-sm:gap-4 [@container_page_(width<352px)]:gap-2">
              <TableButtons
                {...buttonsProps}
                renderFilterButton={isSm || !config.hasQuery}
                phoneLayout={phoneLayout}
                menu={
                  menuInRow &&
                  !config.hasQuery && (
                    <div className="ms-auto">
                      <TableHeaderMenu exportInMenu={exportInMenu} />
                    </div>
                  )
                }
                onExportFitChange={onExportFitChange}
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
export function TableToolbarTitle({
  menuInHeader,
  exportInMenu,
  hasRow = true,
}: {
  menuInHeader?: boolean;
  exportInMenu?: boolean;
  hasRow?: boolean;
}) {
  const {
    config,
    actions,
    display,
    showTitle,
    portal,
    loading,
    slots,
    selectedRows,
  } = useTableContext();
  const hasActions = useToolbarHasActions() && hasRow;
  const hasSelectionBar =
    selectedRows?.length > 0 && Boolean(slots.multiSelectActions);

  if (!showTitle) {
    return null;
  }

  return (
    <div
      className={classNames(
        'grow order-0',
        // On a phone the actions wrap below the title; a divider separates them.
        hasActions &&
          'page-max-sm:basis-full page-max-sm:border-b page-max-sm:border-secondary page-max-sm:pb-3',
        // The selection bar sits as close to the divider as to the row below.
        hasActions && !hasSelectionBar && 'page-max-sm:mb-3',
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
        {menuInHeader && <TableHeaderMenu exportInMenu={exportInMenu} />}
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
  const { config, display, portal, slots, showTitle, selectedRows } =
    useTableContext();
  const isSm = usePageBreakpointDown('sm');
  // On a phone the title row holds the ⋮ menu; the row below holds the
  // labelled buttons that fit, and the search.
  const phoneLayout = isSm && !portal?.toolbar;
  const menuInHeader = phoneLayout && showTitle;
  const [exportFits, setExportFits] = useState(true);
  const hasRow =
    !menuInHeader ||
    config.hasQuery ||
    config.enableExport ||
    Boolean(slots.tableActions) ||
    (selectedRows?.length > 0 && Boolean(slots.multiSelectActions));
  const hasActions = useToolbarHasActions() && hasRow;

  if (!config.hasActionBar) {
    return null;
  }

  return (
    <CardHeader
      className={classNames(
        'border-b border-b-secondary min-h-[77px]',
        hasActions && 'page-max-sm:pb-6',
        // No title row on a phone: the first row starts as far from the top
        // as the rows are from each other and from the bottom.
        hasActions && phoneLayout && !showTitle && 'page-max-sm:pt-6',
        display.headerClassName,
      )}
      data-testid="table-toolbar"
    >
      <CardToolbar
        className={classNames(
          'my-[var(--card-toolbar-my)] flex flex-wrap items-center gap-3 w-full',
          hasActions && 'page-max-sm:mb-0',
          hasActions && phoneLayout && !showTitle && 'page-max-sm:mt-0',
        )}
      >
        <TableToolbarTitle
          menuInHeader={menuInHeader}
          exportInMenu={!exportFits}
          hasRow={hasRow}
        />
        {!portal?.toolbar && hasRow && (
          <TableToolbarActions
            phoneLayout={phoneLayout}
            menuInRow={phoneLayout && !showTitle}
            exportInMenu={!exportFits}
            onExportFitChange={setExportFits}
          />
        )}
      </CardToolbar>
    </CardHeader>
  );
}
