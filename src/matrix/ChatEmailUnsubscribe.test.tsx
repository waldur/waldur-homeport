import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  matrixEmailSettingsRetrieve,
  matrixEmailUnsubscribe,
} from 'waldur-js-client';

import { useChatEmailSettings } from '@/matrix/chat/useChatEmailSettings';
import { useNotify } from '@/store/notify';
import { FakeBroadcastChannel } from '@/test/broadcastChannel';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { ChatEmailUnsubscribe } from './ChatEmailUnsubscribe';

const h = vi.hoisted(() => ({ chatEnabled: false }));

vi.mock('@/matrix/utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isMatrixChatEnabled: () => h.chatEnabled,
}));

// What mastermind signs: URL-safe base64 and colons.
const TOKEN = 'eyJ1Ijo0Mn0:1vHxYz:Qm-_Kp9xTzA';

const confirmButton = () =>
  screen.findByRole('button', { name: 'Turn off chat email' });

const expectSettingsLink = () =>
  expect(
    screen.getByRole('link', { name: 'Notification settings' }),
  ).toHaveAttribute('href', 'chat-notification-settings');

describe('ChatEmailUnsubscribe', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'chat-email-unsubscribe' } as any,
      params: { token: TOKEN },
    });
  });

  afterEach(() => {
    h.chatEnabled = false;
    vi.mocked(useUser).mockReturnValue({} as any);
    vi.unstubAllGlobals();
    FakeBroadcastChannel.open.clear();
  });

  // Link scanners open every link in a mail: only the click may change it.
  it('loading does not call the API', async () => {
    renderWithProviders(<ChatEmailUnsubscribe />);

    expect(await confirmButton()).toBeEnabled();
    expect(matrixEmailUnsubscribe).not.toHaveBeenCalled();
  });

  it('confirm turns mail off', async () => {
    const user = userEvent.setup();
    vi.mocked(matrixEmailUnsubscribe).mockResolvedValue({
      data: { email_level: 'off' },
    } as any);
    renderWithProviders(<ChatEmailUnsubscribe />);

    await user.click(await confirmButton());

    expect(
      await screen.findByText(
        'Chat email is off for the address this mail went to.',
      ),
    ).toBeInTheDocument();
    expect(matrixEmailUnsubscribe).toHaveBeenCalledTimes(1);
    expect(matrixEmailUnsubscribe).toHaveBeenCalledWith({
      body: { token: TOKEN },
    });
    expectSettingsLink();
    expect(
      screen.queryByRole('button', { name: 'Turn off chat email' }),
    ).not.toBeInTheDocument();
  });

  it('expired token shows error', async () => {
    const user = userEvent.setup();
    vi.mocked(matrixEmailUnsubscribe).mockRejectedValue({
      response: { status: 400 },
      status: 400,
    });
    renderWithProviders(<ChatEmailUnsubscribe />);

    await user.click(await confirmButton());

    expect(
      await screen.findByText("This link has expired or isn't valid."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/before you last changed your chat email settings/),
    ).toBeInTheDocument();
    expectSettingsLink();
    expect(
      screen.queryByText(
        'Chat email is off for the address this mail went to.',
      ),
    ).not.toBeInTheDocument();
    // The page says it; a toast on top would say it twice.
    expect(useNotify().showErrorResponse).not.toHaveBeenCalled();
  });

  // The endpoint is idempotent: the same link opened again still works.
  it('second confirm still succeeds', async () => {
    const user = userEvent.setup();
    vi.mocked(matrixEmailUnsubscribe).mockResolvedValue({
      data: { email_level: 'off' },
    } as any);
    const first = renderWithProviders(<ChatEmailUnsubscribe />);
    await user.click(await confirmButton());
    expect(
      await screen.findByText(
        'Chat email is off for the address this mail went to.',
      ),
    ).toBeInTheDocument();
    first.unmount();

    renderWithProviders(<ChatEmailUnsubscribe />);
    expect(
      screen.queryByText(
        'Chat email is off for the address this mail went to.',
      ),
    ).not.toBeInTheDocument();
    await user.click(await confirmButton());

    expect(
      await screen.findByText(
        'Chat email is off for the address this mail went to.',
      ),
    ).toBeInTheDocument();
    expect(matrixEmailUnsubscribe).toHaveBeenCalledTimes(2);
  });

  // Only a refused token means the link is bad; anything else can be retried.
  it('server error keeps the button', async () => {
    const user = userEvent.setup();
    const error = { response: { status: 500 }, status: 500 };
    vi.mocked(matrixEmailUnsubscribe).mockRejectedValue(error);
    renderWithProviders(<ChatEmailUnsubscribe />);

    await user.click(await confirmButton());

    await waitFor(() =>
      expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
        error,
        'Unable to turn off chat email.',
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Turn off chat email' }),
      ).toBeEnabled(),
    );
    expect(
      screen.queryByText("This link has expired or isn't valid."),
    ).not.toBeInTheDocument();
  });

  // Signed in, the toasts have the old level cached on this page, fresh for
  // minutes: the settings link would show it as if nothing had changed.
  it('signed in, refreshes the settings here and in other tabs', async () => {
    const user = userEvent.setup();
    h.chatEnabled = true;
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-uuid' } as any);
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
    const settings = { pause_until: null, mail_available: true };
    vi.mocked(matrixEmailSettingsRetrieve)
      .mockResolvedValueOnce({
        data: { ...settings, email_level: 'mentions' },
      } as any)
      .mockResolvedValueOnce({
        data: { ...settings, email_level: 'off' },
      } as any);
    vi.mocked(matrixEmailUnsubscribe).mockResolvedValue({
      data: { email_level: 'off' },
    } as any);
    const Level = () => <>{useChatEmailSettings().data?.email_level}</>;
    renderWithProviders(
      <>
        <ChatEmailUnsubscribe />
        <Level />
      </>,
    );
    expect(await screen.findByText('mentions')).toBeInTheDocument();
    const [mine] = FakeBroadcastChannel.open;
    const otherTab = new FakeBroadcastChannel(mine.name);
    otherTab.onmessage = vi.fn();

    await user.click(await confirmButton());

    expect(await screen.findByText('off')).toBeInTheDocument();
    expect(matrixEmailSettingsRetrieve).toHaveBeenCalledTimes(2);
    expect(otherTab.onmessage).toHaveBeenCalledTimes(1);
  });
});
