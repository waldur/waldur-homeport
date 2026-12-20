import { useMatrixClient } from './useMatrixClient';

/**
 * Whether the user may notify everyone in a room, by default the active one,
 * with `@room`:
 * receivers' clients honour it only from senders with the room's
 * `notifications.room` power level.
 */
export function useCanMentionRoom(targetRoomId?: string | null): boolean {
  const { client, activeRoomId, userId } = useMatrixClient();
  const roomId = targetRoomId === undefined ? activeRoomId : targetRoomId;
  if (!client || !roomId || !userId) return false;
  return (
    client
      .getRoom(roomId)
      ?.currentState.mayTriggerNotifOfType('room', userId) ?? false
  );
}
