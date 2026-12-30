import { FC } from 'react';

import { REMOVAL_ITEM_LOOK } from 'waldur-ui';

import { ActionItem, ActionItemProps } from './ActionItem';

type RemovalActionItemProps = Omit<
  ActionItemProps,
  'iconNode' | 'className' | 'iconColor'
>;

export const RemovalActionItem: FC<RemovalActionItemProps> = (props) => (
  <ActionItem {...props} {...REMOVAL_ITEM_LOOK} />
);
