import { CrownIcon, CrownSimpleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import {
  callRoundsSetPanelChairs,
  proposalProtectedCallsPartialUpdate,
} from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { RoleEnum } from '@/permissions/enums';
import { GenericPermission } from '@/permissions/types';
import { Call } from '@/proposals/types';
import { ActionItem } from '@/resource/actions/ActionItem';

import { CALL_EXPERTS_QUERY_KEY } from './WaitingForContract';

/** Whoever names the panel chair seats: the call, or one of its rounds on
 * a call whose team is per round. */
interface ChairSeats {
  uuid: string;
  panel_chair_uuid?: string | null;
  panel_vice_chair_uuid?: string | null;
}

interface SetPanelChairButtonProps {
  permission: GenericPermission;
  call: Call;
  /** The round whose seats these are, on a call whose team is per round. */
  round?: ChairSeats;
  /** Re-fetch the call so the chair pointers (and their badges) update. */
  refetch?: () => void;
}

type Seat = 'panel_chair' | 'panel_vice_chair';

const PANEL_MEMBER_ROLES: string[] = [
  RoleEnum.CALL_PANEL_MEMBER,
  RoleEnum.ROUND_PANEL_MEMBER,
];

/**
 * One panel member can be flagged as chair of the call's review panel, and
 * another as its vice-chair. The backend keeps both pointers consistent with
 * the panel member role, so this only toggles them; removing the member
 * clears them server-side. One person holds one seat: taking the other seat
 * gives up the one held.
 */
export const SetPanelChairButton: FC<SetPanelChairButtonProps> = ({
  permission,
  call,
  round,
  refetch,
}) => {
  const user = permission.user_uuid;
  const seats: ChairSeats = round ?? call;
  const isChair = seats.panel_chair_uuid === user;
  const isViceChair = seats.panel_vice_chair_uuid === user;
  const mutation = useManagedMutation<any, any, Partial<Record<Seat, any>>>({
    mutationFn: (body) =>
      round
        ? callRoundsSetPanelChairs({ path: { uuid: round.uuid }, body })
        : proposalProtectedCallsPartialUpdate({
            path: { uuid: call.uuid },
            body,
          }),
    successMessage: translate('Panel chairs have been updated.'),
    errorMessage: translate('Unable to update panel chairs.'),
    refetch,
    // A chair seat is an assignment that may wait for a contract.
    invalidateQueries: [{ queryKey: [CALL_EXPERTS_QUERY_KEY] }],
  });

  if (!PANEL_MEMBER_ROLES.includes(permission.role_name)) {
    return null;
  }

  const take = (seat: Seat) => {
    const other: Seat =
      seat === 'panel_chair' ? 'panel_vice_chair' : 'panel_chair';
    const holdsOther = seat === 'panel_chair' ? isViceChair : isChair;
    mutation.mutate(
      holdsOther ? { [seat]: user, [other]: null } : { [seat]: user },
    );
  };

  return (
    <>
      <ActionItem
        title={
          isChair
            ? translate('Unset panel chair')
            : translate('Set as panel chair')
        }
        action={() =>
          isChair ? mutation.mutate({ panel_chair: null }) : take('panel_chair')
        }
        disabled={mutation.isPending}
        iconNode={<CrownIcon weight="bold" />}
      />
      <ActionItem
        title={
          isViceChair
            ? translate('Unset vice-chair')
            : translate('Set as vice-chair')
        }
        action={() =>
          isViceChair
            ? mutation.mutate({ panel_vice_chair: null })
            : take('panel_vice_chair')
        }
        disabled={mutation.isPending}
        iconNode={<CrownSimpleIcon weight="bold" />}
      />
    </>
  );
};

/**
 * The Chair or Vice-chair badge of a call team row. The seats are the
 * panel's, so only the panel-member row carries it, not the person's other
 * roles in the call (a reviewer is often on the panel too).
 */
export const PanelChairBadge: FC<{
  row: Pick<GenericPermission, 'role_name' | 'user_uuid'>;
  /** The call, or the round whose seats these are. */
  call: Pick<ChairSeats, 'panel_chair_uuid' | 'panel_vice_chair_uuid'>;
}> = ({ row, call }) => {
  if (!PANEL_MEMBER_ROLES.includes(row.role_name) || !row.user_uuid) {
    return null;
  }
  const label =
    row.user_uuid === call.panel_chair_uuid
      ? translate('Chair')
      : row.user_uuid === call.panel_vice_chair_uuid
        ? translate('Vice-chair')
        : null;
  return label ? (
    <Badge variant="neutral" shape="pill" tone="outline">
      {label}
    </Badge>
  ) : null;
};
