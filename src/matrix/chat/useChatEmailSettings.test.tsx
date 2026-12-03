import { focusManager } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MatrixEmailSettings,
  matrixEmailSettingsPartialUpdate,
  matrixEmailSettingsRetrieve,
} from 'waldur-js-client';

import { FakeBroadcastChannel } from '@/test/broadcastChannel';
import { renderHookWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { useChatEmailSettings } from './useChatEmailSettings';

vi.mock('@/matrix/utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isMatrixChatEnabled: () => true,
}));

const SETTINGS: MatrixEmailSettings = {
  email_level: 'mentions',
  pause_until: null,
  mail_available: true,
};
const PAUSED: MatrixEmailSettings = {
  ...SETTINGS,
  pause_until: '2026-11-07T08:00:00.000Z',
};

const renderSettings = async () => {
  const view = renderHookWithProviders(() => useChatEmailSettings());
  await waitFor(() => expect(view.result.current.data).toEqual(SETTINGS));
  return view;
};

// The channel this tab's hook opened; a new channel of the same name stands
// in for another tab.
const otherTab = () => {
  expect(FakeBroadcastChannel.open.size).toBe(1);
  const [mine] = FakeBroadcastChannel.open;
  const channel = new FakeBroadcastChannel(mine.name);
  channel.onmessage = vi.fn();
  return channel;
};

describe('useChatEmailSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-uuid' } as any);
    vi.mocked(matrixEmailSettingsRetrieve).mockResolvedValue({
      data: SETTINGS,
    } as any);
    vi.mocked(matrixEmailSettingsPartialUpdate).mockResolvedValue({
      data: PAUSED,
    } as any);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    FakeBroadcastChannel.open.clear();
    focusManager.setFocused(undefined);
  });

  it('PATCH success tells the other tabs', async () => {
    const { result } = await renderSettings();
    const tab = otherTab();

    await act(() => result.current.update({ pause_until: PAUSED.pause_until }));

    expect(tab.onmessage).toHaveBeenCalledTimes(1);
    // This tab has the answer already, and doesn't hear itself.
    await waitFor(() => expect(result.current.data).toEqual(PAUSED));
    expect(matrixEmailSettingsRetrieve).toHaveBeenCalledTimes(1);
  });

  it('a message from another tab refetches', async () => {
    const { result } = await renderSettings();
    vi.mocked(matrixEmailSettingsRetrieve).mockResolvedValue({
      data: PAUSED,
    } as any);

    act(() => otherTab().postMessage('changed'));

    await waitFor(() => expect(result.current.data).toEqual(PAUSED));
    expect(matrixEmailSettingsRetrieve).toHaveBeenCalledTimes(2);
  });

  it('closes the channel on unmount', async () => {
    const { unmount } = await renderSettings();
    expect(FakeBroadcastChannel.open.size).toBe(1);

    unmount();

    expect(FakeBroadcastChannel.open.size).toBe(0);
  });

  // Inside a sandboxed frame the constructor can throw.
  it.each([
    ['missing', undefined],
    [
      'throwing',
      class {
        constructor() {
          throw new DOMException('Blocked', 'SecurityError');
        }
      },
    ],
  ])('a %s BroadcastChannel does not throw', async (_name, channel) => {
    vi.stubGlobal('BroadcastChannel', channel);
    const { result, unmount } = await renderSettings();

    await act(() => result.current.update({ pause_until: PAUSED.pause_until }));

    await waitFor(() => expect(result.current.data).toEqual(PAUSED));
    expect(() => unmount()).not.toThrow();
  });

  // A pause set on another device takes effect when Waldur is looked at again,
  // stale or not.
  it('refetches when the tab is focused again', async () => {
    await renderSettings();

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() =>
      expect(matrixEmailSettingsRetrieve).toHaveBeenCalledTimes(2),
    );
  });

  // Impersonation switches the user in place, without a reload: the person's
  // tab must not show the previous identity's settings, nor the toasts obey
  // its pause, while theirs load.
  it('a switch of user asks again, and shows none of the old settings', async () => {
    const { result, rerender } = await renderSettings();
    let answer: (settings: MatrixEmailSettings) => void = () => {};
    vi.mocked(matrixEmailSettingsRetrieve).mockReturnValue(
      new Promise((resolve) => {
        answer = (data) => resolve({ data } as any);
      }) as any,
    );

    vi.mocked(useUser).mockReturnValue({ uuid: 'other-uuid' } as any);
    rerender();

    expect(result.current.data).toBeUndefined();
    expect(result.current.isLoading).toBe(true);
    act(() => answer(PAUSED));
    await waitFor(() => expect(result.current.data).toEqual(PAUSED));
    expect(matrixEmailSettingsRetrieve).toHaveBeenCalledTimes(2);
  });

  it('a PATCH answer is kept for the user who made it', async () => {
    const { result, rerender } = await renderSettings();
    const other: MatrixEmailSettings = { ...SETTINGS, email_level: 'off' };
    vi.mocked(matrixEmailSettingsRetrieve).mockResolvedValue({
      data: other,
    } as any);
    vi.mocked(useUser).mockReturnValue({ uuid: 'other-uuid' } as any);
    rerender();
    await waitFor(() => expect(result.current.data).toEqual(other));

    await act(() => result.current.update({ pause_until: PAUSED.pause_until }));

    await waitFor(() => expect(result.current.data).toEqual(PAUSED));
    // Back to the first user, whose settings are still fresh and untouched.
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-uuid' } as any);
    rerender();
    expect(result.current.data).toEqual(SETTINGS);
    expect(matrixEmailSettingsRetrieve).toHaveBeenCalledTimes(2);
  });
});
