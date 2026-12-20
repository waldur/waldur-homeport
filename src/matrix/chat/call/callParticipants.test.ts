import { Track } from 'livekit-client';
import { describe, expect, it } from 'vitest';

import { findPinned, pickCompactTracks } from './callParticipants';

const camera = (identity: string, on = true, isLocal = false): any => ({
  participant: { identity, isLocal },
  source: Track.Source.Camera,
  ...(on && {
    publication: { source: Track.Source.Camera, isMuted: false, track: {} },
  }),
});
const screenOf = (identity: string, isLocal = false, live = true): any => ({
  participant: { identity, isLocal },
  source: Track.Source.ScreenShare,
  publication: {
    source: Track.Source.ScreenShare,
    isMuted: !live,
    track: live ? {} : undefined,
  },
});
const me = camera('me', true, true);
const pick = (tracks: any[], options = {}) =>
  pickCompactTracks(tracks, { pin: null, speakerId: null, ...options });

describe('pickCompactTracks', () => {
  it('shows you while you are alone, whether or not your camera is on', () => {
    expect(pick([me])).toEqual({ main: me, corner: undefined });
    const off = camera('me', false, true);
    expect(pick([off])).toEqual({ main: off, corner: undefined });
  });

  it('shows the other person large and you in the corner', () => {
    const bob = camera('bob');
    expect(pick([me, bob])).toEqual({ main: bob, corner: me });
  });

  it('leaves the corner empty while your camera is off', () => {
    const bob = camera('bob');
    expect(pick([camera('me', false, true), bob]).corner).toBeUndefined();
  });

  it('prefers whoever talks, with or without a camera', () => {
    const bob = camera('bob');
    const kenji = camera('kenji', false);
    expect(pick([me, bob, kenji], { speakerId: 'kenji' }).main).toBe(kenji);
    expect(pick([me, kenji, bob]).main).toBe(bob);
  });

  it("puts someone else's screen before the speaker, but never your own", () => {
    const bob = camera('bob');
    const carol = camera('carol');
    const shared = screenOf('carol');
    const speakerId = 'bob';
    expect(pick([me, bob, carol, shared], { speakerId }).main).toBe(shared);
    expect(pick([me, bob, screenOf('me', true)], { speakerId }).main).toBe(bob);
    expect(pick([me, screenOf('me', true)]).main).toBe(me);
  });

  it('ignores a share that has ended', () => {
    const bob = camera('bob');
    expect(pick([me, bob, screenOf('bob', false, false)]).main).toBe(bob);
  });

  it('puts your pin before everything', () => {
    const bob = camera('bob');
    const carol = camera('carol');
    const pin = { identity: 'carol', source: Track.Source.Camera };
    expect(
      pick([me, bob, carol, screenOf('bob')], { pin, speakerId: 'bob' }).main,
    ).toBe(carol);
  });
});

describe('findPinned', () => {
  const pin = { identity: 'bob', source: Track.Source.Camera };

  it('keeps the pin when the person turns their camera on or off', () => {
    const on = camera('bob');
    const off = camera('bob', false);
    expect(findPinned([me, on], pin)).toBe(on);
    expect(findPinned([me, off], pin)).toBe(off);
  });

  it('finds nothing once they have left', () => {
    expect(findPinned([me], pin)).toBeUndefined();
  });
});
