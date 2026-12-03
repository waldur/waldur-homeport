import { useSyncExternalStore } from 'react';

// Mirrored across this browser's tabs, not kept per tab: toasts and OS
// notifications come from every Waldur tab, and the one on the shared screen
// is usually not the tab running the call. The sharing tab keeps a fresh
// timestamp under this key; a tab that crashed stops counting once it is
// stale.
const STORAGE_KEY = 'waldur/chat/screen-share';

export const SCREEN_SHARE_HEARTBEAT_MS = 5_000;

export const SCREEN_SHARE_STALE_MS = 15_000;

// This tab's own share, written by LocalScreenShareReporter inside the call.
// It also holds when storage is unavailable.
let sharing = false;

const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

const onStorage = (event: StorageEvent) => {
  // A null key is localStorage.clear().
  if (event.key === STORAGE_KEY || event.key === null) notify();
};

const subscribeLocalScreenShare = (listener: () => void) => {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
};

const writeStamp = () => {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    // Private mode or blocked storage: only this tab knows.
  }
};

const isAnotherTabSharing = (): boolean => {
  try {
    const stamp = Number(localStorage.getItem(STORAGE_KEY));
    return Date.now() - stamp < SCREEN_SHARE_STALE_MS;
  } catch {
    return false;
  }
};

export const isLocalScreenSharing = (): boolean =>
  sharing || isAnotherTabSharing();

export const setLocalScreenShare = (on: boolean): void => {
  if (sharing === on) return;
  sharing = on;
  if (on) {
    writeStamp();
  } else {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing was stored either.
    }
  }
  notify();
};

/** Keeps the stamp fresh while this tab shares; see SCREEN_SHARE_STALE_MS. */
export const refreshLocalScreenShare = (): void => {
  if (sharing) writeStamp();
};

/** Reactive accessor, so a toast re-renders when sharing starts or stops. */
export const useLocalScreenSharing = (): boolean =>
  useSyncExternalStore(subscribeLocalScreenShare, isLocalScreenSharing);
