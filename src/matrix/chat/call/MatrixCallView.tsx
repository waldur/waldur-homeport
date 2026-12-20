import { LiveKitRoom, RoomAudioRenderer } from '@livekit/components-react';
import '@livekit/components-styles';
import { DisconnectReason, setLogLevel } from 'livekit-client';
import { FC, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { BaseButton } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinnerSimple } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useUser } from '@/workspace/hooks';

import { useMatrixClient } from '../useMatrixClient';
import { useRoomMemberImages } from '../useRoomMemberNames';
import { formatDisplayName } from '../utils';

import { CallEncryptionNotice } from './CallEncryptionNotice';
import { getCallDeviceId } from './callMembership';
import { CallPerson } from './callParticipants';
import { CallStage } from './CallStage';
import { computeLiveKitIdentities } from './liveKitIdentity';
import { LocalScreenShareReporter } from './LocalScreenShareReporter';
import { CallMemberInfo } from './types';
import { useAskToJoin } from './useAskToJoin';
import { useEncryptedRoom } from './useEncryptedRoom';
import { useMatrixCall } from './useMatrixCall';

// LiveKit log level is set inside MatrixCallView's mount effect so the
// module-level side effect can't clobber another consumer of livekit-client
// loaded later in the bundle.

interface IdentityEntry extends CallPerson {
  deviceId: string;
}

function useIdentityMap(entries: IdentityEntry[]): Map<string, CallPerson> {
  const [map, setMap] = useState<Map<string, CallPerson>>(new Map());

  useEffect(() => {
    let cancelled = false;

    async function build() {
      const next = new Map<string, CallPerson>();
      for (const e of entries) {
        for (const identity of await computeLiveKitIdentities(
          e.userId,
          e.deviceId,
        )) {
          next.set(identity, e);
        }
      }
      if (!cancelled) {
        setMap(next);
      }
    }

    build();
    return () => {
      cancelled = true;
    };
  }, [entries]);

  return map;
}

const ConnectingPlaceholder: FC = () => (
  <div className="absolute inset-0 z-2 flex flex-col items-center justify-center gap-3 bg-tertiary text-secondary">
    <LoadingSpinnerSimple />
    <span>{translate('Starting call…')}</span>
  </div>
);

const CallErrorPanel: FC<{
  message: string | null;
  onRetry: () => void;
  onClose: () => void;
}> = ({ message, onRetry, onClose }) => (
  <div className="absolute inset-0 z-2 flex flex-col items-center justify-center-safe gap-3 overflow-y-auto p-4 text-center bg-tertiary text-secondary">
    <LoadingErred
      loadData={onRetry}
      message={message || translate('Could not connect to the call.')}
    />
    <BaseButton
      variant="tertiary"
      size="sm"
      onClick={onClose}
      label={translate('Close')}
    />
  </div>
);

const MatrixCallView: FC<{
  compact?: boolean;
  fullscreenTarget?: HTMLElement | null;
  shownIn?: typeof window;
}> = ({ compact = false, fullscreenTarget, shownIn }) => {
  const {
    credentials,
    callState,
    error,
    startCall,
    endCall,
    markConnected,
    callMembers,
    callRoomId,
    callRoomUuid,
    encrypted,
    callSession,
  } = useMatrixCall();
  const { client, userId } = useMatrixClient();
  const currentUser = useUser();
  const containerRef = useRef<HTMLDivElement>(null);
  const askToJoin = useAskToJoin();

  // Confine the LiveKit log-level mutation to the component's lifetime.
  useEffect(() => {
    setLogLevel('error');
  }, []);

  const displayName =
    currentUser?.full_name || (userId ? formatDisplayName(userId) : '');

  const identityEntries = useMemo<IdentityEntry[]>(() => {
    const myDeviceId = getCallDeviceId(client);
    const entries: IdentityEntry[] = callMembers.map((m: CallMemberInfo) => ({
      userId: m.userId,
      deviceId: m.deviceId,
      displayName: m.displayName,
    }));
    if (userId && myDeviceId && displayName) {
      entries.push({
        userId,
        deviceId: myDeviceId,
        displayName,
      });
    }
    return entries;
  }, [callMembers, client, userId, displayName]);

  const people = useIdentityMap(identityEntries);
  const images = useRoomMemberImages(callRoomUuid ?? undefined);

  const encryptedRoom = useEncryptedRoom(
    encrypted,
    callSession,
    `${userId}:${getCallDeviceId(client)}`,
    () => endCall(translate('Could not connect to the call.')),
  );
  // An encrypted call connects only once its room encrypts what it publishes.
  const roomReady = !encrypted || !!encryptedRoom;

  // Cover the LiveKit handshake so the bare ParticipantTile placeholder doesn't
  // flash into the dock between discovering and connected. The error state is
  // handled separately so a failed call shows why instead of spinning forever.
  const showConnecting =
    callState === 'discovering' || callState === 'connecting';

  return (
    <div
      ref={containerRef}
      className={`matrix-call-view grow overflow-hidden${compact ? ' matrix-call-view--compact' : ''}`}
      data-lk-theme="default"
    >
      {credentials && roomReady && (
        <LiveKitRoom
          room={encryptedRoom}
          serverUrl={credentials.url}
          token={credentials.jwt}
          connect
          audio={false}
          video={false}
          onConnected={markConnected}
          // A user-initiated hang-up ends cleanly; any other disconnect
          // (server gone, signal lost) keeps the room anchored so the error
          // panel stays docked instead of detaching into the floating widget.
          onDisconnected={(reason) =>
            reason === DisconnectReason.CLIENT_INITIATED
              ? endCall()
              : endCall(translate('Could not connect to the call.'))
          }
          onError={() => endCall(translate('Could not connect to the call.'))}
          className="h-full"
        >
          <CallStage
            compact={compact}
            encrypted={encrypted}
            containerRef={containerRef}
            fullscreenTarget={fullscreenTarget}
            shownIn={shownIn}
            askToJoin={askToJoin}
            people={people}
            images={images}
          />
          {encrypted && <CallEncryptionNotice people={people} />}
          {/* Not in the call's element, which moves between windows: one the
              user has not clicked in yet may not start sound. */}
          {createPortal(<RoomAudioRenderer />, document.body)}
          <LocalScreenShareReporter />
        </LiveKitRoom>
      )}
      {showConnecting && <ConnectingPlaceholder />}
      {callState === 'error' && (
        <CallErrorPanel
          message={error}
          // The failed call's room, which need not be the open one.
          onRetry={() =>
            startCall(
              callRoomId && callRoomUuid
                ? { roomId: callRoomId, roomUuid: callRoomUuid }
                : undefined,
            )
          }
          onClose={() => endCall()}
        />
      )}
    </div>
  );
};

export default MatrixCallView;
