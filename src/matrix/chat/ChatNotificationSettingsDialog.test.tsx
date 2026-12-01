import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { ChatNotificationSettingsButton } from './ChatNotificationSettingsButton';
import { ChatNotificationSettingsDialog } from './ChatNotificationSettingsDialog';

const h = vi.hoisted(() => ({
  settings: undefined as any,
  permission: 'default' as string,
}));

vi.mock('./useChatEmailSettings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./useChatEmailSettings')>()),
  useChatEmailSettings: () => ({
    data: h.settings,
    isUpdating: false,
    update: vi.fn(),
  }),
}));

vi.mock('./desktopNotifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./desktopNotifications')>()),
  useDesktopPermission: () => h.permission,
}));

// Each section has its own test; this one is about which of them show.
vi.mock('./RoomNotificationSettings', () => ({
  RoomNotificationSettings: () => <div>room levels</div>,
}));

const SETTINGS = {
  email_level: 'mentions',
  pause_until: null,
  mail_available: true,
};

// Each section is a region named by its heading, so a screen reader can jump
// between them and hears what the pause buttons are for.
const expectSections = (names: string[]) => {
  expect(
    screen
      .getAllByRole('heading', { level: 3 })
      .map((el) => el.textContent)
      .filter((text) => text !== 'Notification settings'),
  ).toEqual(names);
  expect(screen.getAllByRole('region')).toHaveLength(names.length);
  names.forEach((name) =>
    expect(screen.getByRole('region', { name })).toBeInTheDocument(),
  );
};

describe('ChatNotificationSettingsDialog', () => {
  beforeEach(() => {
    ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = true;
    h.settings = SETTINGS;
    h.permission = 'default';
  });

  // Room levels are the chat's own, read by every Matrix client; the rest
  // only says how Waldur notifies, which staff have switched off.
  it('holds only the room levels while staff have chat notifications off', () => {
    ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = false;
    renderWithProviders(<ChatNotificationSettingsDialog />);
    expectSections(['Rooms']);
  });

  it('holds the pause, desktop, email and room settings', () => {
    renderWithProviders(<ChatNotificationSettingsDialog />);
    expectSections(['Pause', 'Desktop notifications', 'Email', 'Rooms']);
    expect(screen.getByRole('region', { name: 'Pause' })).toContainElement(
      screen.getByRole('button', { name: '1 hour' }),
    );
    expect(
      screen.getByRole('radio', { name: 'Mentions and a daily summary' }),
    ).toBeInTheDocument();
    expect(screen.getByText('room levels')).toBeInTheDocument();
  });

  // Desktop is the browser's, email and rooms the account's.
  it('says whose each setting is', () => {
    renderWithProviders(<ChatNotificationSettingsDialog />);
    expect(screen.getByText('This browser')).toBeInTheDocument();
    expect(screen.getAllByText('Your account')).toHaveLength(2);
  });

  // Said rather than left out: a section that vanishes reads as a bug.
  it('says when the browser cannot show desktop notifications', () => {
    h.permission = 'unsupported';
    renderWithProviders(<ChatNotificationSettingsDialog />);
    expectSections(['Pause', 'Desktop notifications', 'Email', 'Rooms']);
    expect(
      screen.getByText('This browser cannot show desktop notifications.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', {
        name: 'Show message text in desktop notifications',
      }),
    ).toBeNull();
  });

  // No chat account yet: nothing to pause or email about.
  it('leaves out pause and email without chat email settings', () => {
    h.settings = null;
    renderWithProviders(<ChatNotificationSettingsDialog />);
    expect(screen.queryByText('Pause')).toBeNull();
    expectSections(['Desktop notifications', 'Rooms']);
  });
});

describe('ChatNotificationSettingsButton', () => {
  beforeEach(() => {
    ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = true;
    h.settings = SETTINGS;
    vi.mocked(useModal().openDialog).mockClear();
  });

  it('opens the notification settings', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ChatNotificationSettingsButton />);
    await user.click(
      screen.getByRole('button', { name: 'Notification settings' }),
    );
    expect(useModal().openDialog).toHaveBeenCalledWith(
      ChatNotificationSettingsDialog,
      { size: 'lg' },
    );
  });

  it('shows a pause', () => {
    h.settings = {
      ...SETTINGS,
      pause_until: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
    renderWithProviders(<ChatNotificationSettingsButton />);
    expect(
      screen.getByRole('button', { name: 'Notification settings (paused)' }),
    ).toBeInTheDocument();
  });

  // A pause left from before staff switched notifications off holds nothing.
  it('shows no pause while staff have chat notifications off', () => {
    ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = false;
    h.settings = {
      ...SETTINGS,
      pause_until: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
    renderWithProviders(<ChatNotificationSettingsButton />);
    expect(
      screen.getByRole('button', { name: 'Notification settings' }),
    ).toBeInTheDocument();
  });
});
