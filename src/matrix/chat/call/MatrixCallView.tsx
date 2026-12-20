import { isEqualTrackRef, isTrackReference } from '@livekit/components-core';
import {
  CarouselLayout,
  DisconnectButton,
  FocusLayout,
  FocusLayoutContainer,
  GridLayout,
  LayoutContextProvider,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useLayoutContext,
  useLocalParticipant,
  usePinnedTracks,
  useRemoteParticipants,
  useSpeakingParticipants,
  useTracks,
} from '@livekit/components-react';
import '@livekit/components-styles';
import {
  CornersInIcon,
  CornersOutIcon,
  LockSimpleIcon,
  PhoneSlashIcon,
  PictureInPictureIcon,
} from '@phosphor-icons/react';
import { DisconnectReason, setLogLevel, Track } from 'livekit-client';
import {
  FC,
  RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { BaseButton, Tooltip } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinnerSimple } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { useUser } from '@/workspace/hooks';

import { useMatrixClient } from '../useMatrixClient';
import { formatDisplayName } from '../utils';

import { AskToJoinMenu } from './AskToJoinMenu';
import { CallEncryptionNotice } from './CallEncryptionNotice';
import { getCallDeviceId } from './callMembership';
import { CallSettingsMenu } from './CallSettingsMenu';
import { CallTrackToggle } from './CallTrackToggle';
import { computeLiveKitIdentities } from './liveKitIdentity';
import { LocalScreenShareReporter } from './LocalScreenShareReporter';
import { MatrixCallPortalContext } from './MatrixCallPortalContext';
import { CallMemberInfo } from './types';
import { AskToJoin, useAskToJoin } from './useAskToJoin';
import { useEncryptedRoom } from './useEncryptedRoom';
import { useFullscreen } from './useFullscreen';
import { useMatrixCall } from './useMatrixCall';

// LiveKit log level is set inside MatrixCallView's mount effect so the
// module-level side effect can't clobber another consumer of livekit-client
// loaded later in the bundle.

interface IdentityEntry {
  userId: string;
  deviceId: string;
  displayName: string;
}

function useIdentityNameMap(entries: IdentityEntry[]): Map<string, string> {
  const [map, setMap] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    let cancelled = false;

    async function build() {
      const next = new Map<string, string>();
      for (const e of entries) {
        for (const identity of await computeLiveKitIdentities(
          e.userId,
          e.deviceId,
        )) {
          next.set(identity, e.displayName);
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

// NameOverrider mutates LiveKit's internal participant tile DOM. The
// queried selectors (.lk-participant-tile, .lk-participant-name, the
// data-lk-local-participant attribute) are LiveKit-version-specific —
// pinned against @livekit/components-react 2.x. A future LiveKit
// upgrade that renames any of these will silently break name overrides
// (falling back to identity hashes); the test suite catches this.
const NameOverrider: FC<{
  containerRef: React.RefObject<HTMLDivElement>;
  identityMap: Map<string, string>;
  localDisplayName: string;
}> = ({ containerRef, identityMap, localDisplayName }) => {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const apply = () => {
      const tiles = container.querySelectorAll('.lk-participant-tile');
      tiles.forEach((tile) => {
        const nameEl = tile.querySelector('.lk-participant-name');
        if (!nameEl) return;
        // Screenshare tiles render `<span>{identity}'s screen</span>` as two
        // adjacent text nodes — only swap the first one to preserve the suffix.
        const firstNode = nameEl.firstChild;
        if (!firstNode || firstNode.nodeType !== Node.TEXT_NODE) return;
        const isLocal =
          tile.getAttribute('data-lk-local-participant') === 'true';
        if (isLocal) {
          if (localDisplayName && firstNode.nodeValue !== localDisplayName) {
            firstNode.nodeValue = localDisplayName;
          }
          return;
        }
        const current = firstNode.nodeValue || '';
        const mapped = identityMap.get(current);
        if (mapped && current !== mapped) {
          firstNode.nodeValue = mapped;
        }
      });
    };

    apply();
    const observer = new MutationObserver(apply);
    observer.observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => observer.disconnect();
  }, [containerRef, identityMap, localDisplayName]);

  return null;
};

// Sticky-debounced active speaker. A candidate must remain the top speaker
// continuously for `delayMs` before we commit to it; while no one is speaking
// we keep the last committed speaker on screen so the compact tile doesn't
// flap on short utterances.
function useStableSpeaker(
  candidateId: string | null,
  delayMs: number,
): string | null {
  const [stableId, setStableId] = useState<string | null>(null);

  useEffect(() => {
    if (!candidateId || candidateId === stableId) return;
    const timer = setTimeout(() => setStableId(candidateId), delayMs);
    return () => clearTimeout(timer);
  }, [candidateId, stableId, delayMs]);

  return stableId;
}

const COMPACT_SPEAKER_DEBOUNCE_MS = 2000;

const CallStage: FC<{
  compact?: boolean;
  encrypted?: boolean;
  containerRef: RefObject<HTMLElement>;
  fullscreenTarget?: HTMLElement | null;
  askToJoin: AskToJoin;
}> = ({
  compact = false,
  encrypted = false,
  containerRef,
  fullscreenTarget,
  askToJoin,
}) => {
  // Fullscreen the host's relocation container (the unit that travels between
  // dock / floating widget / PiP), not the inner view — otherwise the host
  // moves the element out from under fullscreen. Falls back to the view itself
  // if no host container was provided.
  const fsRef = useRef<HTMLElement | null>(null);
  fsRef.current = fullscreenTarget ?? containerRef.current;
  const {
    isFullscreen,
    supported: fullscreenSupported,
    toggle: toggleFullscreen,
  } = useFullscreen(fsRef);
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  const layoutContext = useLayoutContext();
  const pinnedTracks = usePinnedTracks(layoutContext);
  const userPinned = pinnedTracks?.[0];
  const speakers = useSpeakingParticipants();
  const alone = useRemoteParticipants().length === 0;
  const [askOpen, setAskOpen] = useState(false);
  // The widget has no list, which would otherwise reopen by itself after it.
  useEffect(() => {
    if (compact) setAskOpen(false);
  }, [compact]);
  const { localParticipant } = useLocalParticipant();
  const localIdentity = localParticipant?.identity ?? null;

  // Only count an actively-publishing screenshare. A stale publication left
  // over after someone stopped sharing has the same source but no live track,
  // and otherwise locks us into the focus layout with the sharer's avatar.
  const screenShare = tracks.find(
    (t) =>
      isTrackReference(t) &&
      t.publication?.source === Track.Source.ScreenShare &&
      !t.publication.isMuted &&
      Boolean(t.publication.track),
  );

  const liveCameras = tracks.filter(
    (t) =>
      isTrackReference(t) &&
      t.publication?.source === Track.Source.Camera &&
      Boolean(t.publication.track) &&
      !t.publication.isMuted,
  );

  // Focus layout only when there's something specific to focus on: an explicit
  // user pin or an active screenshare. Otherwise fall back to the equal-sized
  // grid so participants stay the same size.
  const focusTrack = userPinned ?? screenShare;
  // Reference equality breaks across renders: usePinnedTracks holds the
  // TrackReference snapshot from pin time, while useTracks may return a fresh
  // object for the same (participant, source). Without isEqualTrackRef the
  // pinned track survives the filter and renders twice (focus + carousel).
  const carouselTracks = focusTrack
    ? tracks.filter((t) => !isEqualTrackRef(t, focusTrack))
    : tracks;

  // Tell the widget what kind of single-video PiP target exists — screenshare
  // wins; otherwise any live camera. Document PiP doesn't need this signal
  // (it shows the whole UI) but the widget uses it for the fallback path on
  // browsers without document PiP support.
  const { setPopOutCandidate, requestTogglePopOut, isInDocumentPiP } =
    useContext(MatrixCallPortalContext);
  const menuContainer =
    isFullscreen || isInDocumentPiP ? containerRef.current : null;
  // Document PiP only — the whole call view goes into an OS window. Hidden
  // entirely on browsers that don't support it (a permanent capability gap).
  const pipSupported =
    typeof window !== 'undefined' && 'documentPictureInPicture' in window;
  useEffect(() => {
    if (screenShare) {
      setPopOutCandidate('screen_share');
    } else if (liveCameras.length > 0) {
      setPopOutCandidate('camera');
    } else {
      setPopOutCandidate(null);
    }
  }, [screenShare, liveCameras.length, setPopOutCandidate]);

  useEffect(() => {
    return () => setPopOutCandidate(null);
  }, [setPopOutCandidate]);

  // Floating widget is too small for a useful grid/carousel. Show a single
  // tile: an active screenshare wins (you usually peek at the widget to keep
  // an eye on shared content), then whoever's actively talking (debounced so
  // short utterances don't flap the view), then any live camera, then any
  // track at all so something always renders. Self is excluded from the
  // speaker pick — in a 1-on-1 you want to see the other person, not yourself.
  const remoteSpeakerId =
    speakers.find((p) => p.identity !== localIdentity)?.identity ?? null;
  const stableSpeakerId = useStableSpeaker(
    remoteSpeakerId,
    COMPACT_SPEAKER_DEBOUNCE_MS,
  );
  // Match by `source` (not `isTrackReference`) so a mic-only speaker still
  // surfaces via their Camera placeholder tile (avatar + name).
  const speakerTrack = stableSpeakerId
    ? tracks.find(
        (t) =>
          t.source === Track.Source.Camera &&
          t.participant?.identity === stableSpeakerId,
      )
    : undefined;
  const otherLiveCameras = localIdentity
    ? liveCameras.filter(
        (t) => isTrackReference(t) && t.participant.identity !== localIdentity,
      )
    : [];
  const otherAnyTracks = localIdentity
    ? tracks.filter(
        (t) =>
          t.participant?.identity && t.participant.identity !== localIdentity,
      )
    : [];
  const compactTrack = compact
    ? (screenShare ?? speakerTrack ?? otherLiveCameras[0] ?? otherAnyTracks[0])
    : undefined;

  return (
    <div className="flex flex-col h-full">
      <div className="relative grow overflow-hidden">
        {compact ? (
          compactTrack ? (
            <FocusLayout trackRef={compactTrack} className="h-full" />
          ) : null
        ) : focusTrack ? (
          <FocusLayoutContainer className="h-full">
            <CarouselLayout tracks={carouselTracks}>
              <ParticipantTile />
            </CarouselLayout>
            <FocusLayout trackRef={focusTrack} />
          </FocusLayoutContainer>
        ) : (
          <GridLayout tracks={tracks} className="h-full">
            <ParticipantTile />
          </GridLayout>
        )}
      </div>
      {alone && !compact && (
        <div className="flex items-center justify-center gap-3 px-4 py-3 text-sm text-secondary">
          <span>{translate("You're the only one here.")}</span>
          <BaseButton
            variant="tertiary"
            size="sm"
            onClick={() => setAskOpen(true)}
            label={translate('Ask someone to join')}
          />
        </div>
      )}
      {/* Custom control bar (instead of LiveKit's <ControlBar variation="minimal">)
          so each icon-only button carries a tooltip explaining what it does.
          TrackToggle / DisconnectButton are the same primitives ControlBar uses
          internally, so the .lk-* styling is unchanged. The four primary
          controls (mic, camera, screen-share, end-call) match the mockup. */}
      <div className="lk-control-bar">
        <CallTrackToggle
          source={Track.Source.Microphone}
          label={translate('Toggle microphone')}
        />
        <CallTrackToggle
          source={Track.Source.Camera}
          label={translate('Toggle camera')}
        />
        <CallTrackToggle
          source={Track.Source.ScreenShare}
          label={translate('Share your screen')}
        />
        {/* Settings / fullscreen / PiP live on the control bar alongside the
            primary controls. Hidden in the cramped floating widget. */}
        {!compact && (
          <>
            <AskToJoinMenu
              ask={askToJoin}
              open={askOpen}
              onOpenChange={setAskOpen}
              container={menuContainer}
            />
            <CallSettingsMenu container={menuContainer} />
            {fullscreenSupported && (
              <Tooltip
                label={
                  isFullscreen
                    ? translate('Exit fullscreen')
                    : translate('Enter fullscreen')
                }
                side="top"
              >
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={
                    isFullscreen
                      ? translate('Exit fullscreen')
                      : translate('Enter fullscreen')
                  }
                  className="lk-button"
                >
                  {isFullscreen ? (
                    <CornersInIcon size={20} weight="bold" />
                  ) : (
                    <CornersOutIcon size={20} weight="bold" />
                  )}
                </button>
              </Tooltip>
            )}
            {pipSupported && (
              <Tooltip
                label={
                  isInDocumentPiP
                    ? translate('Close Picture-in-Picture')
                    : translate('Open in Picture-in-Picture')
                }
                side="top"
              >
                <button
                  type="button"
                  onClick={requestTogglePopOut}
                  aria-label={
                    isInDocumentPiP
                      ? translate('Close Picture-in-Picture')
                      : translate('Open in Picture-in-Picture')
                  }
                  className="lk-button"
                >
                  <PictureInPictureIcon size={20} weight="bold" />
                </button>
              </Tooltip>
            )}
          </>
        )}
        {encrypted && !compact && (
          <Tooltip label={translate('End-to-end encrypted')} side="top">
            <span
              className="lk-button"
              aria-label={translate('End-to-end encrypted')}
              role="img"
            >
              <LockSimpleIcon size={20} weight="bold" />
            </span>
          </Tooltip>
        )}
        <Tooltip label={translate('Leave call')} side="top">
          <DisconnectButton>
            <PhoneSlashIcon size={20} weight="bold" />
          </DisconnectButton>
        </Tooltip>
      </div>
    </div>
  );
};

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
  <div className="absolute inset-0 z-2 flex flex-col items-center justify-center gap-3 p-4 text-center bg-tertiary text-secondary">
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
}> = ({ compact = false, fullscreenTarget }) => {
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

  const identityMap = useIdentityNameMap(identityEntries);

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
          <LayoutContextProvider>
            <CallStage
              compact={compact}
              encrypted={encrypted}
              containerRef={containerRef}
              fullscreenTarget={fullscreenTarget}
              askToJoin={askToJoin}
            />
          </LayoutContextProvider>
          {encrypted && <CallEncryptionNotice identityMap={identityMap} />}
          <RoomAudioRenderer />
          <LocalScreenShareReporter />
          <NameOverrider
            containerRef={containerRef}
            identityMap={identityMap}
            localDisplayName={displayName}
          />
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
