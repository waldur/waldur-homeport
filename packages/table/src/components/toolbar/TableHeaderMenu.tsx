import {
  FunnelSimpleIcon,
  GearIcon,
  GridFourIcon,
  ListIcon,
} from '@phosphor-icons/react';
import { useRef, useState } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  MenuActionItem,
  Popover,
  PopoverAnchor,
  PopoverContent,
} from 'waldur-ui';

import { ActionsMenu } from '../../ActionsDropdown';
import { TableColumnsPanel } from '../../TableColumnsButton';
import { TableExportButton } from '../../TableExportButton';
import { PhoneMenuToggle } from '../../TableMoreActions';

import { useTableButtonsProps } from './useTableButtonsProps';

type MenuProps = Partial<ReturnType<typeof useTableButtonsProps>>;

const getMenuTools = (props: MenuProps) => ({
  showFilter:
    Boolean(props.filters) &&
    ['menu', 'sidebar'].includes(props.filterPosition),
  showColumns: props.hasOptionalColumns && props.mode === 'table',
  showDisplayMode: Boolean(props.gridItem && props.columns?.length),
});

/** Whether the ⋮ holds something even with Export kept out of it. */
export const hasMenuItems = (props: MenuProps) => {
  const tools = getMenuTools(props);
  return (
    tools.showFilter ||
    tools.showColumns ||
    tools.showDisplayMode ||
    Boolean(props.dropdownActions) ||
    (props.enableExport && props.showExportInDropdown)
  );
};

/**
 * A phone table's ⋮, in the title row or, without a title, at the end of
 * the button row: the filter, column settings and display
 * mode, the table's menu actions, and Export when it does not fit as a button.
 * Renders nothing when it would be empty.
 *
 * @internal
 */
export function TableHeaderMenu({ exportInMenu }: { exportInMenu?: boolean }) {
  const props = useTableButtonsProps();
  const anchorRef = useRef<HTMLDivElement>(null);
  const [columnsOpen, setColumnsOpen] = useState(false);

  const { showFilter, showColumns, showDisplayMode } = getMenuTools(props);
  const showExport =
    props.enableExport && (exportInMenu || props.showExportInDropdown);

  if (!hasMenuItems(props) && !showExport) {
    return null;
  }

  // Run once the menu has closed, from its toggle, so whatever opens returns
  // focus there and the menu's own focus return does not close it.
  const afterMenu = (run: () => void) =>
    setTimeout(() => {
      anchorRef.current?.querySelector('button')?.focus();
      run();
    });

  // As the funnel button does (TableToolbar.tsx's onClickFilterButton).
  const openFilters = () =>
    afterMenu(() => {
      if (props.filterPosition === 'sidebar') {
        props.openFiltersDrawer(props.filters, props.formId);
        return;
      }
      if (props.showFilterMenuToggle) {
        props.toggleFilterMenu(false);
        return;
      }
      props.toggleFilterMenu(true);
      if (props.filtersStorage?.length) return;
      setTimeout(() =>
        anchorRef.current
          ?.closest('[data-slot="card"][data-variant="table"]')
          ?.querySelector<HTMLButtonElement>('[data-add-filter]')
          ?.click(),
      );
    });

  const filterCount = props.filtersStorage?.length || 0;

  return (
    <Popover open={columnsOpen} onOpenChange={setColumnsOpen}>
      <PopoverAnchor asChild>
        <div ref={anchorRef} className="ms-auto">
          <ActionsMenu
            toggle={<PhoneMenuToggle size="lg" />}
            side="bottom"
            align="end"
          >
            {showFilter && (
              <MenuActionItem
                label={
                  filterCount
                    ? `${translate('Filter')} (${filterCount})`
                    : translate('Filter')
                }
                iconNode={<FunnelSimpleIcon weight="bold" />}
                action={openFilters}
              />
            )}
            {showColumns && (
              <MenuActionItem
                label={translate('Settings')}
                iconNode={<GearIcon weight="bold" />}
                action={() => afterMenu(() => setColumnsOpen(true))}
              />
            )}
            {showDisplayMode && (
              <MenuActionItem
                label={
                  props.mode === 'grid'
                    ? translate('Table mode')
                    : translate('Grid mode')
                }
                iconNode={
                  props.mode === 'grid' ? (
                    <ListIcon weight="bold" />
                  ) : (
                    <GridFourIcon weight="bold" />
                  )
                }
                action={() =>
                  props.setDisplayMode(props.mode === 'grid' ? 'table' : 'grid')
                }
              />
            )}
            {showExport && <TableExportButton {...props} asDropdownItem />}
            {props.dropdownActions}
          </ActionsMenu>
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={2}
        aria-label={translate('Visible columns')}
        // The closing menu hands focus back to ⋮ after this opens: not a
        // reason to close. A click outside or Escape still does.
        onFocusOutside={(event) => event.preventDefault()}
      >
        <TableColumnsPanel {...props} />
      </PopoverContent>
    </Popover>
  );
}
