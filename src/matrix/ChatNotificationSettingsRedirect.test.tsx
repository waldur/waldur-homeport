import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ModalService } from '@/modal/actions';
import { router } from '@/router';

import { ChatNotificationSettingsDialog } from './chat/ChatNotificationSettingsDialog';
import { ChatNotificationSettingsRedirect } from './ChatNotificationSettingsRedirect';

const h = vi.hoisted(() => ({ chatEnabled: true }));

vi.mock('./utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isMatrixChatEnabled: () => h.chatEnabled,
}));

vi.mock('./chat/ChatNotificationSettingsDialog', () => ({
  ChatNotificationSettingsDialog: () => null,
}));

describe('ChatNotificationSettingsRedirect', () => {
  beforeEach(() => {
    h.chatEnabled = true;
    vi.mocked(ModalService.open).mockClear();
    vi.mocked(router.stateService.go).mockReset();
  });

  // A finished transition closes every dialog, so it opens after the move.
  it('opens the settings over the dashboard once there', async () => {
    let arrive: () => void;
    vi.mocked(router.stateService.go).mockReturnValue(
      new Promise<void>((resolve) => (arrive = resolve)) as any,
    );
    render(<ChatNotificationSettingsRedirect />);
    expect(router.stateService.go).toHaveBeenCalledWith(
      'profile.details',
      {},
      { location: 'replace' },
    );
    expect(ModalService.open).not.toHaveBeenCalled();

    arrive();
    await waitFor(() =>
      expect(ModalService.open).toHaveBeenCalledWith(
        ChatNotificationSettingsDialog,
        { size: 'lg' },
      ),
    );
  });

  it('opens nothing where chat is off', async () => {
    h.chatEnabled = false;
    vi.mocked(router.stateService.go).mockResolvedValue(undefined as any);
    render(<ChatNotificationSettingsRedirect />);
    await waitFor(() => expect(router.stateService.go).toHaveBeenCalled());
    await Promise.resolve();
    expect(ModalService.open).not.toHaveBeenCalled();
  });

  // The user moved on before the dashboard loaded: nothing to open or report.
  it('opens nothing when the move is superseded', async () => {
    vi.mocked(router.stateService.go).mockRejectedValue(
      new Error('The transition has been superseded'),
    );
    render(<ChatNotificationSettingsRedirect />);
    await waitFor(() => expect(router.stateService.go).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));
    expect(ModalService.open).not.toHaveBeenCalled();
  });
});
