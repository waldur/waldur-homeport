import {
  isTrackReference,
  TrackReferenceOrPlaceholder,
} from '@livekit/components-core';
import {
  ParticipantTile,
  TrackMutedIndicator,
  useConnectionQualityIndicator,
  VideoTrack,
} from '@livekit/components-react';
import {
  MonitorIcon,
  PushPinIcon,
  PushPinSlashIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { ConnectionQuality, Participant, Track } from 'livekit-client';
import { FC, useEffect, useRef } from 'react';

import { Avatar, BaseButton, Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';

import { getChatAvatarClass } from '../chatColors';

import { CallTileContext, isLiveCamera, isSamePin } from './callParticipants';

const PoorConnection: FC<{ participant: Participant }> = ({ participant }) => {
  const { quality } = useConnectionQualityIndicator({ participant });
  if (quality !== ConnectionQuality.Poor) return null;
  return (
    <Tooltip label={translate('Poor connection')} side="top">
      <span
        role="img"
        aria-label={translate('Poor connection')}
        className="shrink-0 rounded-md border border-primary bg-primary p-1 text-warning"
      >
        <WarningIcon size={14} weight="bold" />
      </span>
    </Tooltip>
  );
};

interface CallTileProps extends CallTileContext {
  trackRef: TrackReferenceOrPlaceholder;
  width: number;
  height: number;
  /** Just the picture: for tiles too small to carry a name or a button. */
  bare?: boolean;
  canPin?: boolean;
  onRatio?: (ratio: number) => void;
}

/** LiveKit's tile with the chat's own name, avatar and pin in it. */
export const CallTile: FC<CallTileProps> = ({
  trackRef: track,
  width,
  height,
  bare,
  canPin,
  onRatio,
  people,
  images,
  pin,
  setPin,
}) => {
  const { participant, source } = track;
  const person = people.get(participant.identity);
  const fullName =
    person?.displayName || participant.name || participant.identity;
  const isScreen = source === Track.Source.ScreenShare;
  const isPinned = Boolean(pin && isSamePin(track, pin));
  const name = isScreen
    ? participant.isLocal
      ? translate('Your screen')
      : translate("{name}'s screen", { name: fullName })
    : participant.isLocal
      ? translate('You')
      : fullName;

  const pinLabel = isPinned ? translate('Unpin') : translate('Pin for me');

  const videoRef = useRef<HTMLVideoElement>(null);
  const hasVideo = isTrackReference(track);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !onRatio) return;
    const report = () => {
      if (video.videoWidth && video.videoHeight) {
        onRatio(video.videoWidth / video.videoHeight);
      }
    };
    report();
    // A shared window changes shape as it is resized.
    video.addEventListener('resize', report);
    return () => video.removeEventListener('resize', report);
  }, [hasVideo, onRatio]);

  return (
    <ParticipantTile
      trackRef={track}
      className="group/tile shrink-0"
      style={{ width, height }}
    >
      {hasVideo && <VideoTrack ref={videoRef} trackRef={track} />}
      {!isScreen && !isLiveCamera(track) && (
        <div className="absolute inset-0 flex items-center justify-center bg-primary">
          <Avatar
            name={fullName}
            src={person && images.get(person.userId)}
            size={Math.round(Math.min(96, Math.min(width, height) * 0.55))}
            fallbackClassName={getChatAvatarClass(
              person?.userId ?? participant.identity,
            )}
          />
        </div>
      )}
      {!bare && (
        <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-2 leading-none">
          <div className="lk-participant-metadata-item min-w-0">
            {isScreen ? (
              <MonitorIcon
                size={14}
                weight="bold"
                className="me-1 shrink-0 text-quaternary"
              />
            ) : (
              <TrackMutedIndicator
                trackRef={{ participant, source: Track.Source.Microphone }}
                show="muted"
              />
            )}
            <span className="truncate text-xs font-semibold" title={name}>
              {name}
            </span>
          </div>
          <PoorConnection participant={participant} />
        </div>
      )}
      {canPin && (
        <div className="absolute top-1 end-1 opacity-0 transition-opacity group-hover/tile:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100">
          <BaseButton
            variant="tertiary"
            size="sm"
            onClick={() =>
              setPin(
                isPinned ? null : { identity: participant.identity, source },
              )
            }
            tooltip={pinLabel}
            aria-label={`${pinLabel}: ${name}`}
            iconNode={
              isPinned ? (
                <PushPinSlashIcon size={14} weight="bold" />
              ) : (
                <PushPinIcon size={14} weight="bold" />
              )
            }
          />
        </div>
      )}
    </ParticipantTile>
  );
};
