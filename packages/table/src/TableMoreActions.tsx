import { DotsThreeVerticalIcon } from '@phosphor-icons/react';
import { FC, forwardRef, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { BaseButton, usePageBreakpointDown } from 'waldur-ui';

import { ActionsMenu } from './ActionsDropdown';
import { TableExportButton } from './TableExportButton';
import { TableProps } from './types';

interface TableMoreActionsProps extends TableProps {
  actions?: ReactNode;
  showExport?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

// Not the row menu's toggle: that one's `actions-toggle` test id names a row.
export const PhoneMenuToggle = forwardRef<
  HTMLButtonElement,
  { size: 'sm' | 'md' | 'lg' }
>((props, ref) => (
  <BaseButton
    ref={ref}
    variant="text-secondary"
    tooltip={translate('Actions')}
    iconNode={<DotsThreeVerticalIcon weight="bold" />}
    {...props}
  />
));
PhoneMenuToggle.displayName = 'PhoneMenuToggle';

export const TableMoreActions: FC<TableMoreActionsProps> = (props) => {
  // On a phone a "⋯" at the row's end, as in the design.
  const isSm = usePageBreakpointDown('sm');
  const size = props.size ?? props.dropdownActionsSize ?? 'lg';
  const menu = (
    <ActionsMenu
      toggle={isSm ? <PhoneMenuToggle size={size} /> : 'labeled'}
      side="bottom"
      align={isSm ? 'end' : 'start'}
      size={size}
    >
      {props.showExport && <TableExportButton {...props} asDropdownItem />}
      {props.actions}
    </ActionsMenu>
  );
  return isSm ? <div className="ms-auto">{menu}</div> : menu;
};
