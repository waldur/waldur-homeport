import { useMemo } from 'react';

import { MentionCandidate } from './messageContent';
import { useMatrixClient } from './useMatrixClient';
import { useRoomMemberNames } from './useRoomMemberNames';
import { isBotUser, resolveMemberName } from './utils';

interface MentionRoom {
  roomId: string | null;
  roomUuid: string | null;
}

/** Members of `target`, or the active room, to @-mention, by display name. */
export function useMentionCandidates(target?: MentionRoom): MentionCandidate[] {
  const { client, activeRoomId, activeRoomUuid, userId } = useMatrixClient();
  const { roomId, roomUuid } = target ?? {
    roomId: activeRoomId,
    roomUuid: activeRoomUuid,
  };
  const memberNames = useRoomMemberNames(roomUuid);
  return useMemo(() => {
    if (!client || !roomId) return [];
    const room = client.getRoom(roomId);
    if (!room) return [];
    return (
      room
        .getJoinedMembers()
        .map((m: any) => ({
          userId: m.userId as string,
          displayName: resolveMemberName(m.userId, memberNames, m.name),
        }))
        // Exclude self and the appservice bot — the bot isn't a mentionable user.
        .filter(
          (m: MentionCandidate) => m.userId !== userId && !isBotUser(m.userId),
        )
        .sort((a: MentionCandidate, b: MentionCandidate) =>
          a.displayName.localeCompare(b.displayName),
        )
    );
  }, [client, roomId, userId, memberNames]);
}
