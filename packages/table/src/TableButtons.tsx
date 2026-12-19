import { FunctionComponent, ReactNode, useCallback, useEffect } from 'react';
import { useElementWidth, usePageBreakpointDown } from 'waldur-ui';

import { hasMenuItems } from './components/toolbar/TableHeaderMenu';
import { TableColumnButton } from './TableColumnsButton';
import { TableDisplayModeButton } from './TableDisplayModeButton';
import { TableExportButton } from './TableExportButton';
import { TableFilterButton } from './TableFilterButton';
import { TableMoreActions } from './TableMoreActions';
import { TableProps } from './types';

interface TableButtonsProps extends TableProps {
  toggleFilterMenu?(show?: boolean): void;
  showFilterMenuToggle?: boolean;
  renderFilterButton?: boolean;
  /** On a phone: the labelled buttons that fit; the tools are in a ⋮. */
  phoneLayout?: boolean;
  /** The ⋮, when there is no title row to hold it. */
  menu?: ReactNode;
  onExportFitChange?(fits: boolean): void;
}

// The row's gap-4, and the ⋮ toggle's lg size.
const ROW_GAP = 16;
const MENU_WIDTH = 44;

/**
 * A phone table's button row under the title: Export, then the table's own
 * actions with Add last, then the ⋮ when there is no title row. Export
 * leaves for the ⋮ when the row is too narrow; it is measured off-screen
 * meanwhile, to come back.
 */
const PhoneButtonRow: FunctionComponent<TableButtonsProps> = (props) => {
  const [rowRef, rowWidth] = useElementWidth();
  const [exportRef, exportWidth] = useElementWidth();
  const [actionsRef, actionsWidth] = useElementWidth();
  const menuWidth =
    props.menu && hasMenuItems(props) ? ROW_GAP + MENU_WIDTH : 0;
  const exportFits =
    !props.tableActions ||
    exportWidth + ROW_GAP + actionsWidth + menuWidth <= rowWidth;
  const showExport = props.enableExport && !props.showExportInDropdown;
  const { onExportFitChange } = props;
  useEffect(() => {
    onExportFitChange?.(exportFits);
  }, [exportFits, onExportFitChange]);

  return (
    <div ref={rowRef} className="relative flex gap-4 w-full">
      {showExport && (
        <div
          ref={exportRef}
          className={
            exportFits
              ? 'flex shrink-0'
              : 'absolute invisible pointer-events-none'
          }
          aria-hidden={!exportFits}
        >
          <TableExportButton {...props} />
        </div>
      )}
      {props.tableActions && (
        // Its natural width, not squeezed beside Export, or a squeezed row
        // would read as one that fits.
        <div
          ref={actionsRef}
          className="flex flex-wrap gap-4 shrink-0 max-w-full"
        >
          {props.tableActions}
        </div>
      )}
      {props.menu}
    </div>
  );
};

export const TableButtons: FunctionComponent<TableButtonsProps> = (props) => {
  const isSm = usePageBreakpointDown('sm');

  // On a phone Export joins the menu when there is one; alone it stays a button.
  const showExportInDropdown =
    props.enableExport &&
    (props.showExportInDropdown || (isSm && Boolean(props.dropdownActions)));

  const onClickFilterButton = useCallback(
    (event) => {
      if (props.filterPosition === 'sidebar') {
        props.openFiltersDrawer(props.filters, props.formId);
      } else if (props.showFilterMenuToggle) {
        // The filter row is open: the funnel hides it, as it shows it.
        props.toggleFilterMenu(false);
      } else {
        // The filter row is hidden: show it before the Add-filter click
        // below (see TableToolbar.tsx's onClickFilterButton).
        props.toggleFilterMenu(true);
        const parent: HTMLElement = event.target.closest(
          '[data-slot="card"][data-variant="table"]',
        );
        if (!parent) return;
        const addFilterButton =
          parent.querySelector<HTMLButtonElement>('[data-add-filter]');
        if (addFilterButton) {
          // Applied filters come back with the row; with none, the menu
          // to add one opens.
          if (!props.filtersStorage?.length) {
            addFilterButton.click();
            event.stopPropagation();
          }
        }
      }
    },
    [
      props.openFiltersDrawer,
      props.toggleFilterMenu,
      props.filterPosition,
      props.showFilterMenuToggle,
      props.filtersStorage,
    ],
  );

  if (props.phoneLayout) {
    return <PhoneButtonRow {...props} />;
  }

  const showDefaultActions =
    Boolean(props.dropdownActions) ||
    props.enableExport ||
    props.filters ||
    Boolean(props.gridItem && props.columns.length) ||
    props.hasOptionalColumns;

  return (
    <>
      {showDefaultActions && (
        <div className="flex page-sm:justify-end page-max-sm:flex-wrap whitespace-nowrap gap-3 page-max-sm:gap-4 [@container_page_(width<352px)]:gap-2 grow page-sm:grow-0 page-max-sm:order-last empty:hidden">
          {/* Filter */}
          {props.renderFilterButton !== false &&
            ['menu', 'sidebar'].includes(props.filterPosition) &&
            props.filters && (
              <TableFilterButton
                onClick={onClickFilterButton}
                hasFilter={!!props.filtersStorage?.length}
                filterCount={props.filtersStorage?.length || 0}
                size={props.dropdownActionsSize}
              />
            )}
          {/* Display mode */}
          {Boolean(props.gridItem && props.columns.length) && (
            <TableDisplayModeButton
              mode={props.mode}
              setDisplayMode={props.setDisplayMode}
            />
          )}
          {/* Optional columns */}
          {props.hasOptionalColumns && <TableColumnButton {...props} />}
          {/* Main actions */}
          {showExportInDropdown ? (
            <TableMoreActions
              {...props}
              actions={props.dropdownActions}
              size={props.dropdownActionsSize}
              showExport
            />
          ) : (
            <>
              {props.enableExport && <TableExportButton {...props} />}
              {Boolean(props.dropdownActions) && (
                <TableMoreActions
                  {...props}
                  actions={props.dropdownActions}
                  size={props.dropdownActionsSize}
                />
              )}
            </>
          )}
        </div>
      )}
      {(!props.standalone || props.standaloneActionsInTable || isSm) &&
        props.tableActions}
    </>
  );
};
