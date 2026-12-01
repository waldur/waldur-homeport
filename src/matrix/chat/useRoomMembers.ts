import { useMatrixClient } from './useMatrixClient';
import {
  useRoomMemberImages,
  useRoomMemberNames,
  useRoomMemberRoles,
} from './useRoomMemberNames';
import { resolveMemberName } from './utils';

interface RoomMember {
  userId: string;
  name: string;
  /** Live Waldur profile image URL; undefined when the user has none. */
  image?: string;
  membership: string;
  powerLevel: number;
  /** What the member takes part as, where the kind of room names it. */
  roleLabel?: string;
}

/**
 * Joined + invited members of the active room, sorted joined-first then by
 * power level. Names resolve to canonical Waldur full names. Shared by the
 * members list and the header's member count so both read one source.
 */
export function useRoomMembers(): RoomMember[] {
  const { client, activeRoomId, activeRoomUuid } = useMatrixClient();
  const memberNames = useRoomMemberNames(activeRoomUuid ?? undefined);
  const memberImages = useRoomMemberImages(activeRoomUuid ?? undefined);
  const memberRoles = useRoomMemberRoles(activeRoomUuid ?? undefined);

  if (!client || !activeRoomId) return [];

  const room = client.getRoom(activeRoomId);
  if (!room) return [];

  const allMembers = [
    ...room.getJoinedMembers(),
    ...room.getMembersWithMembership('invite'),
  ];

  return allMembers
    .map((m: any) => ({
      userId: m.userId as string,
      name: resolveMemberName(m.userId, memberNames, m.name),
      image: memberImages.get(m.userId),
      membership: m.membership as string,
      // The SDK's level, not the power-level table: from room version 12 the
      // room's creators are left out of the table and outrank every level.
      powerLevel: (m.powerLevel ?? 0) as number,
      roleLabel: memberRoles.get(m.userId),
    }))
    .sort((a, b) => {
      // Joined before invited, then by power level.
      if (a.membership !== b.membership) {
        return a.membership === 'join' ? -1 : 1;
      }
      // Compared, not subtracted: Infinity - Infinity is NaN.
      return (
        Number(b.powerLevel > a.powerLevel) -
        Number(b.powerLevel < a.powerLevel)
      );
    });
}
