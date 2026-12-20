import {
  useRemoteParticipants,
  useRoomContext,
} from '@livekit/components-react';
import { WarningIcon } from '@phosphor-icons/react';
import { RoomEvent } from 'livekit-client';
import { FC, useEffect, useReducer } from 'react';

import { translate } from '@/i18n';

import { CallPerson } from './callParticipants';

/**
 * Names the participants of an encrypted call whose media arrives in clear,
 * such as from a client without end-to-end encryption. It is not shown: in
 * clear, it could as well come from the call server as from them.
 */
export const CallEncryptionNotice: FC<{
  people: Map<string, CallPerson>;
}> = ({ people }) => {
  const room = useRoomContext();
  const participants = useRemoteParticipants();
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    room.on(RoomEvent.ParticipantEncryptionStatusChanged, refresh);
    room.on(RoomEvent.TrackPublished, refresh);
    return () => {
      room.off(RoomEvent.ParticipantEncryptionStatusChanged, refresh);
      room.off(RoomEvent.TrackPublished, refresh);
    };
  }, [room]);

  const inClear = participants.filter(
    (p) => p.trackPublications.size > 0 && !p.isEncrypted,
  );
  if (!inClear.length) return null;
  const names = inClear.map(
    (p) => people.get(p.identity)?.displayName || p.name || p.identity,
  );
  return (
    <div
      className="absolute top-2 left-1/2 -translate-x-1/2 z-1 flex items-center gap-1.5 max-w-[calc(100%-16px)] py-1 px-2.5 rounded-md bg-warning-subtle text-warning text-xs"
      role="status"
    >
      <WarningIcon size={16} weight="bold" />
      <span>
        {translate('Not shown, not end-to-end encrypted: {names}', {
          names: names.join(', '),
        })}
      </span>
    </div>
  );
};
