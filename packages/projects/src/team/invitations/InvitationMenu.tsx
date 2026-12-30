import { FC } from 'react';
import { ActionsMenu } from 'waldur-table';

import { InvitationCancelItem } from './InvitationCancelItem';
import { InvitationDeleteItem } from './InvitationDeleteItem';
import { InvitationSendItem } from './InvitationSendItem';
import { InvitationItemProps } from './types';

interface InvitationMenuProps extends InvitationItemProps {
  /** Offers Delete too: staff only. */
  canDelete?: boolean;
}

/** What can be done with an invitation, in its row's menu. */
export const InvitationMenu: FC<InvitationMenuProps> = ({
  canDelete,
  ...props
}) => (
  <ActionsMenu>
    <InvitationSendItem {...props} />
    <InvitationCancelItem {...props} />
    {canDelete && (
      <InvitationDeleteItem
        invitation={props.invitation}
        refetch={props.refetch}
      />
    )}
  </ActionsMenu>
);
