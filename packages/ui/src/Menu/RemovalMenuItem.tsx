import { TrashIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { MenuActionItem, MenuActionItemProps } from './MenuActionItem';

/** How a menu row that deletes something looks: a red bin and red text. */
export const REMOVAL_ITEM_LOOK = {
  iconNode: <TrashIcon weight="bold" />,
  iconColor: 'danger',
  className: 'text-danger',
} as const satisfies Partial<MenuActionItemProps>;

/** A menu row that deletes something. */
export const RemovalMenuItem: FC<
  Omit<MenuActionItemProps, keyof typeof REMOVAL_ITEM_LOOK>
> = (props) => <MenuActionItem {...props} {...REMOVAL_ITEM_LOOK} />;
