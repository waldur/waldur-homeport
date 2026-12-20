import {
  isTrackReference,
  TrackReferenceOrPlaceholder,
} from '@livekit/components-core';
import { Track } from 'livekit-client';

/**
 * Who or what is pinned, by person rather than by track: turning a camera on
 * or off replaces the track, and must not lose the pin.
 */
export interface CallPin {
  identity: string;
  source: Track.Source;
}

export const isSamePin = (track: TrackReferenceOrPlaceholder, pin: CallPin) =>
  track.participant.identity === pin.identity && track.source === pin.source;

export interface CallPerson {
  userId: string;
  displayName: string;
}

/** What every tile needs besides its own track. */
export interface CallTileContext {
  /** LiveKit identity, which is a hash, to the person behind it. */
  people: Map<string, CallPerson>;
  /** Matrix user id to profile picture. */
  images: Map<string, string>;
  pin: CallPin | null;
  setPin: (pin: CallPin | null) => void;
}

/** The pinned track as it is now; nothing once that person has left. */
export const findPinned = (
  tracks: TrackReferenceOrPlaceholder[],
  pin: CallPin | null,
) => (pin ? tracks.find((track) => isSamePin(track, pin)) : undefined);

/** A muted or ended publication can outlive its picture. */
const isLive = (
  track: TrackReferenceOrPlaceholder,
  source: Track.Source,
): boolean =>
  isTrackReference(track) &&
  track.publication.source === source &&
  !track.publication.isMuted &&
  Boolean(track.publication.track);

export const isLiveCamera = (track: TrackReferenceOrPlaceholder) =>
  isLive(track, Track.Source.Camera);

export const isLiveScreen = (track: TrackReferenceOrPlaceholder) =>
  isLive(track, Track.Source.ScreenShare);

/**
 * What the mini view shows: one large tile, and yourself in its corner. Your
 * own shared screen is left out, so you see people while you present.
 */
export const pickCompactTracks = (
  tracks: TrackReferenceOrPlaceholder[],
  { pin, speakerId }: { pin: CallPin | null; speakerId: string | null },
) => {
  const cameras = tracks.filter((t) => t.source === Track.Source.Camera);
  const own = cameras.find((t) => t.participant.isLocal);
  const others = cameras.filter((t) => !t.participant.isLocal);
  const main =
    findPinned(tracks, pin) ??
    tracks.find((t) => !t.participant.isLocal && isLiveScreen(t)) ??
    others.find((t) => t.participant.identity === speakerId) ??
    others.find(isLiveCamera) ??
    others[0] ??
    own;
  const corner = own && own !== main && isLiveCamera(own) ? own : undefined;
  return { main, corner };
};
