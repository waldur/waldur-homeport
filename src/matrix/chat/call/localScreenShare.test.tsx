import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isLocalScreenSharing,
  SCREEN_SHARE_HEARTBEAT_MS,
  SCREEN_SHARE_STALE_MS,
  setLocalScreenShare,
  useLocalScreenSharing,
} from './localScreenShare';
import { LocalScreenShareReporter } from './LocalScreenShareReporter';

const KEY = 'waldur/chat/screen-share';

const useLocalParticipant = vi.fn();

vi.mock('@livekit/components-react', () => ({
  useLocalParticipant: () => useLocalParticipant(),
}));

const sharing = (isScreenShareEnabled: boolean) =>
  useLocalParticipant.mockReturnValue({ isScreenShareEnabled });

const SharingProbe = () => (
  <span data-testid="probe">{String(useLocalScreenSharing())}</span>
);

const probe = () => screen.getByTestId('probe').textContent;

// What another Waldur tab's reporter does, seen from this tab.
const otherTabStamps = (stamp: string | null) => {
  if (stamp === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, stamp);
  window.dispatchEvent(
    new StorageEvent('storage', { key: KEY, newValue: stamp }),
  );
};

describe('localScreenShare', () => {
  beforeEach(() => {
    setLocalScreenShare(false);
    localStorage.clear();
    useLocalParticipant.mockReset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-06T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reports sharing on and off', () => {
    render(<SharingProbe />);
    sharing(false);
    const { rerender } = render(<LocalScreenShareReporter />);
    expect(isLocalScreenSharing()).toBe(false);
    expect(probe()).toBe('false');

    sharing(true);
    rerender(<LocalScreenShareReporter />);
    expect(isLocalScreenSharing()).toBe(true);
    expect(probe()).toBe('true');

    sharing(false);
    rerender(<LocalScreenShareReporter />);
    expect(isLocalScreenSharing()).toBe(false);
    expect(probe()).toBe('false');
  });

  it('resets to false on unmount', () => {
    render(<SharingProbe />);
    sharing(true);
    const { unmount } = render(<LocalScreenShareReporter />);
    expect(isLocalScreenSharing()).toBe(true);

    // Leaving the call unmounts LiveKitRoom while the share is still on.
    unmount();
    expect(isLocalScreenSharing()).toBe(false);
    expect(probe()).toBe('false');
  });

  it("another tab's fresh stamp counts as sharing", () => {
    localStorage.setItem(KEY, String(Date.now() - 1000));
    expect(isLocalScreenSharing()).toBe(true);
  });

  it('a stale stamp does not count', () => {
    localStorage.setItem(KEY, String(Date.now()));
    vi.advanceTimersByTime(SCREEN_SHARE_STALE_MS - 1);
    expect(isLocalScreenSharing()).toBe(true);

    // The sharing tab crashed and stopped refreshing it.
    vi.advanceTimersByTime(1);
    expect(isLocalScreenSharing()).toBe(false);
  });

  it('stopping removes the key', () => {
    setLocalScreenShare(true);
    expect(localStorage.getItem(KEY)).toBe(String(Date.now()));

    setLocalScreenShare(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('refreshes the stamp while sharing and stops on unmount', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    sharing(true);
    const { unmount } = render(<LocalScreenShareReporter />);
    const started = Date.now();
    expect(setItem).toHaveBeenLastCalledWith(KEY, String(started));

    vi.advanceTimersByTime(SCREEN_SHARE_HEARTBEAT_MS);
    expect(setItem).toHaveBeenLastCalledWith(
      KEY,
      String(started + SCREEN_SHARE_HEARTBEAT_MS),
    );
    vi.advanceTimersByTime(SCREEN_SHARE_HEARTBEAT_MS);
    expect(setItem).toHaveBeenCalledTimes(3);

    unmount();
    expect(localStorage.getItem(KEY)).toBeNull();
    vi.advanceTimersByTime(SCREEN_SHARE_HEARTBEAT_MS * 3);
    expect(setItem).toHaveBeenCalledTimes(3);
  });

  it('does not refresh the stamp while not sharing', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    sharing(false);
    render(<LocalScreenShareReporter />);
    vi.advanceTimersByTime(SCREEN_SHARE_HEARTBEAT_MS * 3);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('a storage event re-renders the hook', () => {
    render(<SharingProbe />);
    expect(probe()).toBe('false');

    act(() => otherTabStamps(String(Date.now())));
    expect(probe()).toBe('true');

    act(() => otherTabStamps(null));
    expect(probe()).toBe('false');
  });

  it('storage that throws falls back to the local flag', () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('', 'SecurityError');
      });
    }
    render(<SharingProbe />);
    sharing(true);
    const { unmount } = render(<LocalScreenShareReporter />);
    expect(isLocalScreenSharing()).toBe(true);
    expect(probe()).toBe('true');

    vi.advanceTimersByTime(SCREEN_SHARE_HEARTBEAT_MS);
    unmount();
    expect(isLocalScreenSharing()).toBe(false);
    expect(probe()).toBe('false');
  });
});
