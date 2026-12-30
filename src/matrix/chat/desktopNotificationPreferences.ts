import { useSyncExternalStore } from 'react';

import store from '@/store/store';
import { getUser } from '@/workspace/selectors';

// Per browser, like the notification permission itself, and per signed-in
// user in it: on a shared browser the next user must not inherit the last
// one's message text on the lock screen.
const STORAGE_PREFIX = 'waldur/chat/desktop-notifications/';

// Read from the store, not a hook: the ask pipeline asks outside React.
const getUserUuid = (): string | null =>
  getUser(store.getState())?.uuid ?? null;

const STORAGE_NAMES = {
  showMessageText: 'show-message-text',
  permissionNoticeDismissed: 'permission-notice-dismissed',
  ownMessageSent: 'own-message-sent',
  hiddenAsk: 'hidden-ask',
  pushWhenClosed: 'push-when-closed',
} as const;

type Preference = keyof typeof STORAGE_NAMES;

type DesktopNotificationPreferences = Record<Preference, boolean>;

const PREFERENCES = Object.keys(STORAGE_NAMES) as Preference[];

const DEFAULTS: DesktopNotificationPreferences = {
  showMessageText: false,
  permissionNoticeDismissed: false,
  ownMessageSent: false,
  hiddenAsk: false,
  pushWhenClosed: true,
};

const storageKey = (user: string, preference: Preference) =>
  `${STORAGE_PREFIX}${user}/${STORAGE_NAMES[preference]}`;

// `undefined` when storage can't be read, or there is no one signed in to
// read it for.
const readStored = (
  user: string | null,
  preference: Preference,
): boolean | undefined => {
  if (!user) return undefined;
  try {
    const stored = localStorage.getItem(storageKey(user, preference));
    return stored === null ? DEFAULTS[preference] : stored === 'true';
  } catch {
    return undefined;
  }
};

// Storage is read on every call, as another tab may have changed it: a hidden
// tab posts a notification with nothing subscribed to hear the change. The
// object is replaced only when a value differs, so the hook gets a stable
// snapshot, and it keeps a choice made while storage can't be read until the
// page reloads.
let preferences: DesktopNotificationPreferences | null = null;

// Choices storage refused (quota full) while it can still be read: without
// them the old stored value would win again on the next read. Per page.
let unsaved: Partial<DesktopNotificationPreferences> = {};

// Whose the two above are; another user starts again from storage.
let preferencesUser: string | null = null;

const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

const onStorage = (event: StorageEvent) => {
  // A null key is localStorage.clear().
  if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) notify();
};

const subscribeDesktopNotificationPreferences = (listener: () => void) => {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
};

const getPreferences = (): DesktopNotificationPreferences => {
  const user = getUserUuid();
  if (user !== preferencesUser) {
    preferencesUser = user;
    unsaved = {};
    // Not null: the hook still gets a new snapshot if the values differ.
    preferences = preferences && { ...DEFAULTS };
  }
  const current = preferences ?? DEFAULTS;
  const next = { ...current };
  PREFERENCES.forEach((preference) => {
    next[preference] =
      unsaved[preference] ??
      readStored(user, preference) ??
      current[preference];
  });
  if (
    !preferences ||
    PREFERENCES.some((preference) => next[preference] !== current[preference])
  ) {
    preferences = next;
  }
  return preferences;
};

const setPreference = (preference: Preference, on: boolean): void => {
  if (getPreferences()[preference] === on) return;
  try {
    // Signed out, a choice holds for the page only.
    if (!preferencesUser) throw new Error('No one is signed in');
    const key = storageKey(preferencesUser, preference);
    // The default is no entry, so going back to it never hits the quota.
    if (on === DEFAULTS[preference]) localStorage.removeItem(key);
    else localStorage.setItem(key, String(on));
    delete unsaved[preference];
  } catch {
    unsaved[preference] = on;
  }
  preferences = { ...getPreferences(), [preference]: on };
  notify();
};

export const getShowMessageText = (): boolean =>
  getPreferences().showMessageText;

export const setShowMessageText = (on: boolean): void =>
  setPreference('showMessageText', on);

export const isPermissionNoticeDismissed = (): boolean =>
  getPreferences().permissionNoticeDismissed;

export const dismissPermissionNotice = (): void =>
  setPreference('permissionNoticeDismissed', true);

export const markOwnMessageSent = (): void =>
  setPreference('ownMessageSent', true);

export const hasSentOwnMessage = (): boolean => getPreferences().ownMessageSent;

export const markHiddenAsk = (): void => setPreference('hiddenAsk', true);

export const hadHiddenAsk = (): boolean => getPreferences().hiddenAsk;

export const getPushWhenClosed = (): boolean => getPreferences().pushWhenClosed;

export const setPushWhenClosed = (on: boolean): void =>
  setPreference('pushWhenClosed', on);

/** Forget the in-memory copy and read storage again. Primarily used by tests. */
export const resetDesktopNotificationPreferences = (): void => {
  preferences = null;
  unsaved = {};
  preferencesUser = getUserUuid();
  notify();
};

/** Reactive accessor so the notice and the menu re-render on a change. */
export const useDesktopNotificationPreferences =
  (): DesktopNotificationPreferences =>
    useSyncExternalStore(
      subscribeDesktopNotificationPreferences,
      getPreferences,
    );
