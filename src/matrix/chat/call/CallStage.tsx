import {
  useLocalParticipant,
  useRemoteParticipants,
  useSpeakingParticipants,
  useTracks,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { FC, RefObject, useContext, useEffect, useRef, useState } from 'react';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';

import { CallControlBar } from './CallControlBar';
import { CallFocus } from './CallFocus';
import { CallGrid } from './CallGrid';
import { STACKED_MIN_WIDTH, STAGE_PADDING } from './callLayout';
import { CallLock } from './CallLock';
import {
  CallPerson,
  CallPin,
  findPinned,
  isLiveScreen,
  pickCompactTracks,
} from './callParticipants';
import { CallTile } from './CallTile';
import { MatrixCallPortalContext } from './MatrixCallPortalContext';
import { AskToJoin } from './useAskToJoin';
import { useElementSize } from './useElementSize';
import { useFullscreen } from './useFullscreen';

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
/** Yourself in the mini view. */
const CORNER_TILE = { width: 88, height: 50 };

interface CallStageProps {
  compact: boolean;
  encrypted: boolean;
  containerRef: RefObject<HTMLElement>;
  fullscreenTarget?: HTMLElement | null;
  /** The window the call is in: the page's or a Picture-in-Picture one. */
  shownIn?: typeof window;
  askToJoin: AskToJoin;
  people: Map<string, CallPerson>;
  images: Map<string, string>;
}

export const CallStage: FC<CallStageProps> = ({
  compact,
  encrypted,
  containerRef,
  fullscreenTarget,
  shownIn,
  askToJoin,
  people,
  images,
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
  // A stale publication left over after someone stopped sharing has no live
  // track, and would hold the large tile with nothing in it.
  const shown = tracks.filter(
    (t) => t.source === Track.Source.Camera || isLiveScreen(t),
  );

  const [pin, setPin] = useState<CallPin | null>(null);
  const pinned = findPinned(shown, pin);
  const pinLeft = Boolean(pin && !pinned);
  useEffect(() => {
    if (pinLeft) setPin(null);
  }, [pinLeft]);
  const tileContext = { people, images, pin, setPin };

  const speakers = useSpeakingParticipants();
  const alone = useRemoteParticipants().length === 0;
  const [askOpen, setAskOpen] = useState(false);
  // The mini view has no list, which would otherwise reopen by itself after it.
  useEffect(() => {
    if (compact) setAskOpen(false);
  }, [compact]);
  const { localParticipant } = useLocalParticipant();
  const localIdentity = localParticipant?.identity ?? null;
  const speakerId = useStableSpeaker(
    speakers.find((p) => p.identity !== localIdentity)?.identity ?? null,
    COMPACT_SPEAKER_DEBOUNCE_MS,
  );

  const screenShare = shown.find(isLiveScreen);
  const { isInDocumentPiP, dockedChat } = useContext(MatrixCallPortalContext);

  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const size = useElementSize(stageEl, shownIn);
  const detached = isFullscreen || isInDocumentPiP;
  const chat = compact || detached ? null : dockedChat;
  const height = chat?.stageMaxHeight ?? size.height;
  const area = {
    width: Math.max(0, size.width - 2 * STAGE_PADDING),
    height: Math.max(0, height - 2 * STAGE_PADDING),
  };
  const focus = pinned ?? screenShare;
  const { main, corner } = pickCompactTracks(shown, { pin, speakerId });

  return (
    <div className="flex flex-col h-full">
      <div
        ref={setStageEl}
        data-testid="call-stage"
        className="relative min-h-0 grow overflow-hidden"
        // While only the bar shows above a chat, nobody can see the tiles.
        style={{ visibility: area.height === 0 ? 'hidden' : undefined }}
      >
        {compact ? (
          <>
            {main && <CallTile {...tileContext} {...size} trackRef={main} />}
            {corner && (
              <div className="absolute end-1.5 bottom-1.5 z-1">
                <CallTile
                  {...tileContext}
                  {...CORNER_TILE}
                  trackRef={corner}
                  bare
                />
              </div>
            )}
          </>
        ) : (
          <div className="h-full p-2">
            {focus ? (
              <CallFocus
                {...tileContext}
                main={focus}
                others={shown.filter((t) => t !== focus)}
                {...area}
              />
            ) : (
              <CallGrid {...tileContext} {...area} tracks={shown} />
            )}
          </div>
        )}
        {/* Docked, the lock is beside the room name. */}
        {encrypted && detached && (
          <div className="absolute top-3 start-3 z-1 flex rounded-md border border-primary bg-primary p-1.5">
            <CallLock />
          </div>
        )}
        {alone && !compact && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-1 flex justify-center px-3">
            <div className="pointer-events-auto flex items-center gap-3 rounded-md border border-primary bg-primary px-3 py-1.5 text-sm text-secondary">
              <span>{translate("You're the only one here.")}</span>
              <BaseButton
                variant="tertiary"
                size="sm"
                onClick={() => setAskOpen(true)}
                label={translate('Ask someone to join')}
              />
            </div>
          </div>
        )}
      </div>
      <CallControlBar
        compact={compact}
        narrow={size.width > 0 && size.width < STACKED_MIN_WIDTH}
        isFullscreen={isFullscreen}
        fullscreenSupported={fullscreenSupported}
        toggleFullscreen={toggleFullscreen}
        ask={askToJoin}
        askOpen={askOpen}
        setAskOpen={setAskOpen}
        chat={chat}
        menuContainer={detached ? containerRef.current : null}
      />
    </div>
  );
};
