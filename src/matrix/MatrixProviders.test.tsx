import { render, screen, within } from '@testing-library/react';
import { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';

// vi.mock factories are hoisted above everything else in the file.
const { stub, pass } = vi.hoisted(() => ({
  stub: (name: string) => () => <div data-testid={name} />,
  pass: ({ children }: PropsWithChildren) => <>{children}</>,
}));

vi.mock('@/matrix/chat/MatrixChatProvider', () => ({
  MatrixChatProvider: pass,
}));
vi.mock('@/matrix/chat/call/MatrixCallProvider', () => ({
  MatrixCallProvider: ({ children }: PropsWithChildren) => (
    <div data-testid="call-provider">{children}</div>
  ),
}));
vi.mock('@/matrix/chat/call/MatrixCallPortalProvider', () => ({
  MatrixCallPortalProvider: pass,
}));
vi.mock('@/matrix/chat/MatrixComposerDraftContext', () => ({
  MatrixComposerDraftProvider: pass,
}));
vi.mock('@/matrix/chat/call/MatrixCallHost', () => ({
  MatrixCallHost: stub('call-host'),
}));
vi.mock('@/matrix/chat/MatrixAutoConnect', () => ({
  MatrixAutoConnect: stub('auto-connect'),
}));
vi.mock('@/matrix/chat/MatrixAskToasts', () => ({
  MatrixAskToasts: stub('ask-toasts'),
}));
vi.mock('@/matrix/chat/MatrixDesktopNotifications', () => ({
  MatrixDesktopNotifications: stub('desktop-notifications'),
}));
vi.mock('@/matrix/chat/MatrixUnreadTitle', () => ({
  MatrixUnreadTitle: stub('unread-title'),
}));
vi.mock('@/matrix/chat/MatrixRoomListSync', () => ({
  MatrixRoomListSync: stub('room-list-sync'),
}));

import MatrixProviders from './MatrixProviders';

describe('MatrixProviders', () => {
  beforeEach(() => {
    ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = true;
  });

  it('notifies of chat activity while staff have chat notifications on', () => {
    render(<MatrixProviders>app</MatrixProviders>);
    expect(screen.getByTestId('ask-toasts')).toBeInTheDocument();
    expect(screen.getByTestId('desktop-notifications')).toBeInTheDocument();
  });

  // Outside it, joining a call from a toast would silently do nothing.
  it('gives the toasts access to the call', () => {
    render(<MatrixProviders>app</MatrixProviders>);
    expect(
      within(screen.getByTestId('call-provider')).getByTestId('ask-toasts'),
    ).toBeInTheDocument();
  });

  // Whatever the mail type: the switch covers every way chat notifies.
  it('shows no toasts or desktop notifications while they are off', () => {
    ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = false;
    render(<MatrixProviders>app</MatrixProviders>);
    expect(screen.queryByTestId('ask-toasts')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('desktop-notifications'),
    ).not.toBeInTheDocument();
    // Chat itself goes on.
    expect(screen.getByTestId('auto-connect')).toBeInTheDocument();
    expect(screen.getByTestId('unread-title')).toBeInTheDocument();
    expect(screen.getByText('app')).toBeInTheDocument();
  });
});
