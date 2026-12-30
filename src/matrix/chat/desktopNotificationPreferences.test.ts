import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import store from '@/store/store';
import { setCurrentUser } from '@/workspace/actions';

import {
  dismissPermissionNotice,
  getPushWhenClosed,
  getShowMessageText,
  hadHiddenAsk,
  hasSentOwnMessage,
  isPermissionNoticeDismissed,
  markHiddenAsk,
  markOwnMessageSent,
  resetDesktopNotificationPreferences,
  setPushWhenClosed,
  setShowMessageText,
  useDesktopNotificationPreferences,
} from './desktopNotificationPreferences';

const DEFAULTS = {
  showMessageText: false,
  permissionNoticeDismissed: false,
  ownMessageSent: false,
  hiddenAsk: false,
  pushWhenClosed: true,
};

const signIn = (uuid: string | null) =>
  store.dispatch(setCurrentUser(uuid ? ({ uuid } as any) : null));

beforeEach(() => {
  localStorage.clear();
  signIn('user-a');
  resetDesktopNotificationPreferences();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('desktopNotificationPreferences', () => {
  // A shared browser: the next user must not show the last one's message
  // text on the lock screen.
  it("keeps each signed-in user's choices apart", () => {
    setShowMessageText(true);
    dismissPermissionNotice();

    signIn('user-b');
    expect(getShowMessageText()).toBe(false);
    expect(isPermissionNoticeDismissed()).toBe(false);
    markOwnMessageSent();

    signIn('user-a');
    expect(getShowMessageText()).toBe(true);
    expect(isPermissionNoticeDismissed()).toBe(true);
    expect(hasSentOwnMessage()).toBe(false);
  });

  it('holds nothing while signed out', () => {
    setShowMessageText(true);
    signIn(null);
    expect(getShowMessageText()).toBe(false);

    setShowMessageText(true);
    signIn('user-b');
    expect(getShowMessageText()).toBe(false);
    expect(Object.keys(localStorage)).toEqual([
      'waldur/chat/desktop-notifications/user-a/show-message-text',
    ]);
  });

  it('storage unavailable falls back to defaults', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('', 'QuotaExceededError');
    });

    expect(getShowMessageText()).toBe(false);
    expect(isPermissionNoticeDismissed()).toBe(false);
    expect(hasSentOwnMessage()).toBe(false);
    expect(hadHiddenAsk()).toBe(false);
    const { result } = renderHook(() => useDesktopNotificationPreferences());
    expect(result.current).toEqual(DEFAULTS);

    act(() => dismissPermissionNotice());

    expect(result.current.permissionNoticeDismissed).toBe(true);
  });

  it('remembers choices in this browser', () => {
    const { result } = renderHook(() => useDesktopNotificationPreferences());

    act(() => {
      setShowMessageText(true);
      dismissPermissionNotice();
      markOwnMessageSent();
      markHiddenAsk();
    });

    expect(result.current).toEqual({
      showMessageText: true,
      permissionNoticeDismissed: true,
      ownMessageSent: true,
      hiddenAsk: true,
      pushWhenClosed: true,
    });
    expect(
      localStorage.getItem(
        'waldur/chat/desktop-notifications/user-a/show-message-text',
      ),
    ).toBe('true');

    // A reload reads storage again.
    act(() => resetDesktopNotificationPreferences());

    expect(getShowMessageText()).toBe(true);
    expect(isPermissionNoticeDismissed()).toBe(true);
    expect(hasSentOwnMessage()).toBe(true);
    expect(hadHiddenAsk()).toBe(true);

    act(() => setShowMessageText(false));

    expect(result.current.showMessageText).toBe(false);
    expect(getShowMessageText()).toBe(false);
  });

  // Storage full: reads still work, writes throw. The stored "on" must not
  // win again on the next read.
  it('turning text off sticks when storage is full', () => {
    localStorage.setItem(
      'waldur/chat/desktop-notifications/user-a/show-message-text',
      'true',
    );
    expect(getShowMessageText()).toBe(true);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('', 'QuotaExceededError');
    });

    setShowMessageText(false);

    expect(getShowMessageText()).toBe(false);
    expect(getShowMessageText()).toBe(false);
    resetDesktopNotificationPreferences();
    expect(getShowMessageText()).toBe(false);
  });

  // Only for this page: a reload reads storage, which never took the value.
  it('a choice storage could not take holds until reload', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('', 'QuotaExceededError');
    });

    setShowMessageText(true);
    dismissPermissionNotice();
    markOwnMessageSent();
    markHiddenAsk();

    const expected = {
      showMessageText: true,
      permissionNoticeDismissed: true,
      ownMessageSent: true,
      hiddenAsk: true,
      pushWhenClosed: true,
    };
    const { result } = renderHook(() => useDesktopNotificationPreferences());
    expect(result.current).toEqual(expected);
    expect(getShowMessageText()).toBe(true);
    expect(isPermissionNoticeDismissed()).toBe(true);
    expect(hasSentOwnMessage()).toBe(true);
    expect(hadHiddenAsk()).toBe(true);

    act(() => setShowMessageText(false));
    expect(getShowMessageText()).toBe(false);
  });

  // Text turned off in one tab must reach the hidden ones before they post,
  // and those have nothing subscribed.
  it("follows another tab's change", () => {
    const key = 'waldur/chat/desktop-notifications/user-a/show-message-text';
    expect(getShowMessageText()).toBe(false);
    localStorage.setItem(key, 'true');
    expect(getShowMessageText()).toBe(true);

    const { result } = renderHook(() => useDesktopNotificationPreferences());
    expect(result.current.showMessageText).toBe(true);
    act(() => {
      localStorage.setItem(key, 'false');
      window.dispatchEvent(new StorageEvent('storage', { key }));
    });
    expect(result.current.showMessageText).toBe(false);
    expect(getShowMessageText()).toBe(false);

    act(() => {
      localStorage.setItem(
        'waldur/chat/desktop-notifications/user-a/permission-notice-dismissed',
        'true',
      );
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });
    expect(result.current.permissionNoticeDismissed).toBe(true);
  });

  // On by default, unlike the others: no entry has to mean on.
  it('push when closed is on until turned off', () => {
    const key = 'waldur/chat/desktop-notifications/user-a/push-when-closed';
    expect(getPushWhenClosed()).toBe(true);

    setPushWhenClosed(false);
    expect(getPushWhenClosed()).toBe(false);
    expect(localStorage.getItem(key)).toBe('false');

    resetDesktopNotificationPreferences();
    expect(getPushWhenClosed()).toBe(false);

    setPushWhenClosed(true);
    expect(localStorage.getItem(key)).toBeNull();
    resetDesktopNotificationPreferences();
    expect(getPushWhenClosed()).toBe(true);
  });

  // The next user on a shared browser gets the default, not the last one's off.
  it("push when closed is each signed-in user's own", () => {
    setPushWhenClosed(false);

    signIn('user-b');
    expect(getPushWhenClosed()).toBe(true);

    signIn('user-a');
    expect(getPushWhenClosed()).toBe(false);
  });
});
