import { ComponentProps, FC } from 'react';

import { TeamMembersList } from 'waldur-proposals';

import { TeamTableComponent } from '@/customer/team/TeamTableComponent';
import { isGrantReasonEnabled } from '@/permissions/grantReason';

import { useCanRemoveTeamMember } from './useCanRemoveTeamMember';

type SharedProps = ComponentProps<typeof TeamMembersList>;

/** The shared list of a team's members, for the portal's user. */
export const UsersList: FC<
  Omit<SharedProps, 'Table' | 'showGrantReason' | 'canRemoveRow'> & {
    /** Whether this row may be removed, when the scope has rules of its own
     * (e.g. a proposal team). Without it the scope's team permission decides. */
    canRemoveRow?: SharedProps['canRemoveRow'];
  }
> = ({ canRemoveRow, ...props }) => {
  const canRemoveMember = useCanRemoveTeamMember(
    props.scope,
    Boolean(canRemoveRow),
  );
  return (
    <TeamMembersList
      {...props}
      Table={TeamTableComponent}
      showGrantReason={isGrantReasonEnabled()}
      canRemoveRow={canRemoveRow ?? (() => canRemoveMember)}
    />
  );
};
