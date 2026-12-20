import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FC, useContext, useLayoutEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { useUser } from '@/workspace/hooks';

const h = vi.hoisted(() => ({
  callState: 'idle' as
    'idle' | 'discovering' | 'connecting' | 'connected' | 'error',
  callRoomId: null as string | null,
  callRoomUuid: null as string | null,
  matrixClient: {} as any,
  room: {} as any,
  rooms: [] as any[],
  memberNames: new Map<string, string>(),
  cancelRecording: vi.fn(),
  registerRoomView: vi.fn(),
  width: 800,
}));

vi.mock('./useMatrixClient', () => ({
  useMatrixClient: () => h.matrixClient,
}));

vi.mock('./useAllMatrixRooms', () => ({
  useAllMatrixRooms: () => ({ rooms: h.rooms }),
}));

vi.mock('./useMatrixRoom', () => ({
  useMatrixRoom: () => h.room,
}));

vi.mock('./useRoomMemberNames', () => ({
  useRoomMemberNames: () => h.memberNames,
  useRoomMemberImages: () => new Map(),
}));

vi.mock('./call/useMatrixCall', () => ({
  useMatrixCall: () => ({
    callState: h.callState,
    callRoomId: h.callRoomId,
    callRoomUuid: h.callRoomUuid,
  }),
}));

vi.mock('./call/useElementSize', () => ({
  useElementSize: () => ({ width: h.width, height: 700 }),
}));

vi.mock('./MatrixMessageList', () => ({
  MatrixMessageList: ({ loading }: { loading: boolean }) => (
    <div data-testid="message-list" data-loading={String(loading)} />
  ),
}));

vi.mock('./MatrixMessageInput', () => ({
  MatrixMessageInput: () => <div data-testid="message-input" />,
}));

vi.mock('./MatrixTypingIndicator', () => ({
  MatrixTypingIndicator: () => <div data-testid="typing-indicator" />,
}));

vi.mock('./MatrixSyncStatus', () => ({
  MatrixSyncStatus: ({ state }: { state: string }) => (
    <div data-testid="sync-status" data-state={state} />
  ),
}));

vi.mock('./MatrixChatHeader', () => ({
  MatrixChatHeader: () => null,
}));

vi.mock('./voice/useVoiceRecorder', () => ({
  useVoiceRecorder: () => ({
    state: 'recording',
    elapsedMs: 0,
    supported: true,
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(null),
    cancel: h.cancelRecording,
  }),
}));

vi.mock('./MatrixDesktopNotificationsNotice', () => ({
  MatrixDesktopNotificationsNotice: () => <div data-testid="desktop-notice" />,
}));

vi.mock('./call/CallInProgressBanner', () => ({
  CallInProgressBanner: () => <div data-testid="call-banner" />,
}));

import { MatrixCallPortalContext } from './call/MatrixCallPortalContext';
import { MatrixCallPortalProvider } from './call/MatrixCallPortalProvider';
import { MatrixChatDrawer } from './MatrixChatDrawer';

beforeEach(() => {
  ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = true;
  vi.mocked(useUser).mockReturnValue({ full_name: 'Test User' } as any);
  h.width = 800;
  h.callState = 'idle';
  h.callRoomId = null;
  h.callRoomUuid = null;
  h.matrixClient = {
    connect: vi.fn(),
    connectionState: 'connected',
    userId: '@me:s',
    error: null,
    activeRoomId: '!room1:s',
    activeRoomUuid: 'room-1',
    requestedRoomUuid: 'room-1',
    registerRoomView: h.registerRoomView,
    showRoomHere: vi.fn(),
  };
  h.room = {
    messages: [],
    typingUsers: [],
    markRoomRead: vi.fn(),
    loading: false,
    loadingOlder: false,
    hasOlderMessages: false,
    loadOlderMessages: vi.fn(),
  };
  h.rooms = [];
  h.memberNames = new Map();
  h.cancelRecording.mockClear();
  h.registerRoomView.mockReset();
});

describe('MatrixChatDrawer — the room on screen', () => {
  // Asked for later, a view mounting beside another view's room would first
  // paint the notice for a room it is about to open.
  it('asks for its room before the first paint', () => {
    let connectsBeforePaint = 0;
    const Painted: FC = () => {
      useLayoutEffect(() => {
        connectsBeforePaint = h.matrixClient.connect.mock.calls.length;
      }, []);
      return null;
    };

    render(
      <>
        <MatrixChatDrawer roomUuid="room-1" />
        <Painted />
      </>,
    );

    expect(connectsBeforePaint).toBe(1);
  });

  it('registers as a view on the room and unregisters on unmount', () => {
    const unregister = vi.fn();
    h.registerRoomView.mockReturnValue(unregister);

    const { unmount } = render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(h.registerRoomView).toHaveBeenCalledWith('room-1');
    unmount();
    expect(unregister).toHaveBeenCalled();
  });

  it('shows a retry when the switch to this room failed', () => {
    h.matrixClient.activeRoomUuid = 'other-room';
    h.matrixClient.failedRoomUuid = 'room-1';
    h.matrixClient.error = 'Could not open the conversation.';

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(
      screen.getByText('Could not open the conversation.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('message-list')).not.toBeInTheDocument();
  });

  it('offers no join for a call in another room', () => {
    h.matrixClient.activeRoomUuid = 'other-room';

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.queryByTestId('call-banner')).not.toBeInTheDocument();
  });

  it('shows no retry over a room that opened after all', () => {
    h.matrixClient.failedRoomUuid = 'room-1';
    h.matrixClient.error = 'Could not open the conversation.';

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.getByTestId('message-list')).toBeInTheDocument();
  });

  it('shows no retry for an error about something else', () => {
    h.matrixClient.activeRoomUuid = 'other-room';
    h.matrixClient.failedRoomUuid = 'other-room';
    h.matrixClient.error = 'Connection lost, reconnecting...';

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.getByTestId('message-list')).toBeInTheDocument();
  });

  it('docks no call while another room is the active one', () => {
    h.matrixClient.activeRoomUuid = 'other-room';
    h.callState = 'connected';
    h.callRoomId = '!room1:s';

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.queryByTestId('dock-slot')).not.toBeInTheDocument();
  });

  it('shows no typing from another room', () => {
    h.matrixClient.activeRoomUuid = 'other-room';

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument();
  });

  it("loads rather than show another room's messages", () => {
    h.matrixClient.activeRoomUuid = 'other-room';

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.getByTestId('message-list')).toHaveAttribute(
      'data-loading',
      'true',
    );
  });

  describe('while another view has the room', () => {
    beforeEach(() => {
      h.matrixClient.activeRoomUuid = 'other-room';
      h.matrixClient.requestedRoomUuid = 'other-room';
    });

    it("says so instead of loading the other room's messages", () => {
      render(<MatrixChatDrawer roomUuid="room-1" />);

      expect(
        screen.getByText('Another conversation is open'),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('message-list')).not.toBeInTheDocument();
    });

    it('brings its room here', async () => {
      const user = userEvent.setup();
      render(<MatrixChatDrawer roomUuid="room-1" />);

      await user.click(screen.getByRole('button', { name: 'Open here' }));

      expect(h.matrixClient.showRoomHere).toHaveBeenCalledWith('room-1');
    });

    it('keeps the composer', () => {
      render(<MatrixChatDrawer roomUuid="room-1" />);

      expect(screen.getByTestId('message-input')).toBeInTheDocument();
    });

    it('waits for the client while it connects', () => {
      h.matrixClient.connectionState = 'connecting';

      render(<MatrixChatDrawer roomUuid="room-1" />);

      expect(
        screen.queryByText('Another conversation is open'),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId('message-list')).toHaveAttribute(
        'data-loading',
        'true',
      );
    });
  });
});

describe('MatrixChatDrawer — dock slot + chat layout', () => {
  it('does not render the dock slot when no call is active', () => {
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(screen.queryByTestId('dock-slot')).toBeNull();
    expect(screen.getByTestId('message-list')).toBeInTheDocument();
    expect(screen.getByTestId('message-input')).toBeInTheDocument();
  });

  it('renders the dock slot when the call is connected in this room', () => {
    h.callState = 'connected';
    h.callRoomId = '!room1:s';
    h.callRoomUuid = 'room-1';
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(screen.getByTestId('dock-slot')).toBeInTheDocument();
    expect(screen.getByTestId('message-list')).toBeInTheDocument();
  });

  it('docks the error panel in this room instead of floating it', () => {
    h.callState = 'error';
    h.callRoomId = '!room1:s';
    h.callRoomUuid = 'room-1';
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(screen.getByTestId('dock-slot')).toBeInTheDocument();
  });

  it('hides the chat-visibility toggle in the error state', () => {
    h.callState = 'error';
    h.callRoomId = '!room1:s';
    h.callRoomUuid = 'room-1';
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(screen.getByTestId('dock-slot')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /hide chat|show chat/i }),
    ).toBeNull();
  });

  it('does not show the cross-room banner for a failed call elsewhere', () => {
    h.callState = 'error';
    h.callRoomId = '!other-room:s';
    h.callRoomUuid = 'other-room-uuid';
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(
      screen.queryByRole('button', { name: /return to call/i }),
    ).toBeNull();
  });

  it('shows the cross-room banner instead of the dock slot when the call is in a different room', () => {
    h.callState = 'connected';
    h.callRoomId = '!other-room:s';
    h.callRoomUuid = 'other-room-uuid';
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(screen.queryByTestId('dock-slot')).toBeNull();
    expect(
      screen.getByRole('button', { name: /return to call/i }),
    ).toBeInTheDocument();
  });

  // A project has exactly one room; switching conversations belongs to the
  // room list, which remounts the drawer.
  it('offers no room switcher even when several rooms are active', () => {
    h.rooms = [
      { uuid: 'room-1', state: 'active', room_alias: '#a:s', room_name: 'A' },
      { uuid: 'room-2', state: 'active', room_alias: '#b:s', room_name: 'B' },
    ];
    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(
      screen.queryByRole('combobox', { name: 'Select chat room' }),
    ).toBeNull();
  });
});

describe('MatrixChatDrawer — does not own the call view', () => {
  it('source does not import MatrixCallView (call lives in the host)', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync('src/matrix/chat/MatrixChatDrawer.tsx', 'utf8');
    expect(source).not.toMatch(/MatrixCallView/);
    expect(source).toMatch(/MatrixCallDockSlot/);
  });
});

describe('MatrixChatDrawer — ended session', () => {
  it('says the session has ended and reconnects on reload', async () => {
    h.matrixClient = {
      ...h.matrixClient,
      connectionState: 'ended',
      activeRoomId: null,
    };

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(
      screen.getByText('Your chat session has ended.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('message-input')).toBeNull();
    // Mounting the drawer connects too; only the click should count here.
    h.matrixClient.connect.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(h.matrixClient.connect).toHaveBeenCalledWith('room-1');
  });
});

describe('MatrixChatDrawer — desktop notifications offer', () => {
  it('sits above the composer while staff have chat notifications on', () => {
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(screen.getByTestId('desktop-notice')).toBeInTheDocument();
  });

  it('is not offered while they are off', () => {
    ENV.plugins.WALDUR_CORE.MATRIX_CHAT_NOTIFICATIONS_ENABLED = false;
    render(<MatrixChatDrawer roomUuid="room-1" />);
    expect(screen.getByTestId('message-input')).toBeInTheDocument();
    expect(screen.queryByTestId('desktop-notice')).not.toBeInTheDocument();
  });
});

describe('MatrixChatDrawer — a session restart', () => {
  const restarting = () => {
    h.matrixClient.connectionState = 'connecting';
    h.matrixClient.activeRoomId = null;
    h.matrixClient.activeRoomUuid = null;
    h.matrixClient.recovering = true;
  };

  it('keeps the conversation it holds on screen with no connecting notice', () => {
    restarting();
    h.room.restoring = true;
    h.room.messages = [
      { eventId: 'm1', sender: '@o:s', body: 'hey', timestamp: 0 },
    ];

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.getByTestId('message-list')).toHaveAttribute(
      'data-loading',
      'false',
    );
    expect(screen.queryByTestId('sync-status')).not.toBeInTheDocument();
  });

  it('shows a spinner when it holds no conversation yet', () => {
    restarting();
    h.room.restoring = false;

    render(<MatrixChatDrawer roomUuid="room-1" />);

    expect(screen.getByTestId('message-list')).toHaveAttribute(
      'data-loading',
      'true',
    );
  });
});

describe('MatrixChatDrawer — call and chat layout', () => {
  // Stands in for the call's bar, which the host renders in another tree.
  const ChatButton: FC = () => {
    const { dockedChat, setIsInDocumentPiP } = useContext(
      MatrixCallPortalContext,
    );
    return (
      <>
        {dockedChat && (
          <button onClick={dockedChat.toggle}>
            chat {dockedChat.visible ? 'shown' : 'hidden'} {dockedChat.unread}
          </button>
        )}
        <button onClick={() => setIsInDocumentPiP(true)}>pip</button>
      </>
    );
  };
  const ui = () => (
    <MatrixCallPortalProvider>
      <ChatButton />
      <MatrixChatDrawer roomUuid="room-1" />
    </MatrixCallPortalProvider>
  );
  const chatButton = () => screen.queryByRole('button', { name: /^chat/ });
  const layout = () => screen.getByTestId('conversation-body').dataset.layout;

  beforeEach(() => {
    h.callState = 'connected';
    h.callRoomId = '!room1:s';
    h.callRoomUuid = 'room-1';
    h.rooms = [{ uuid: 'room-1', state: 'active', unreadCount: 3 }];
  });

  it('puts the chat beside the call in a wide conversation', () => {
    h.width = 1074;
    render(ui());
    expect(layout()).toBe('beside');
  });

  it('puts the chat below the call in a drawer', () => {
    render(ui());
    expect(layout()).toBe('stacked');
    expect(screen.getByTestId('message-input')).toBeInTheDocument();
    expect(screen.queryByTestId('desktop-notice')).toBeNull();
  });

  it('opens on the call where only one fits, and switches to the chat', async () => {
    h.width = 358;
    render(ui());
    const slot = screen.getByTestId('dock-slot');
    expect(screen.queryByTestId('message-list')).toBeNull();

    await userEvent.click(screen.getByText('chat hidden 3'));
    expect(screen.getByTestId('message-list')).toBeInTheDocument();
    // The very same element: losing it would float the call over the chat.
    expect(screen.getByTestId('dock-slot')).toBe(slot);
  });

  it('keeps the dock slot when the chat is hidden or the width changes', async () => {
    const { rerender } = render(ui());
    const slot = screen.getByTestId('dock-slot');
    await userEvent.click(screen.getByText('chat shown 3'));
    expect(screen.queryByTestId('message-list')).toBeNull();
    expect(screen.queryByTestId('message-input')).toBeNull();
    for (const width of [1074, 358, 800]) {
      h.width = width;
      rerender(ui());
      expect(screen.getByTestId('dock-slot')).toBe(slot);
    }
  });

  it('keeps the chat mounted when a call starts', () => {
    h.callState = 'idle';
    h.callRoomId = null;
    const { rerender } = render(ui());
    const input = screen.getByTestId('message-input');
    h.callState = 'connected';
    h.callRoomId = '!room1:s';
    rerender(ui());
    expect(screen.getByTestId('message-input')).toBe(input);
  });

  it.each([
    ['fails', () => (h.callState = 'error')],
    [
      'moves to Picture-in-Picture',
      () => userEvent.click(screen.getByText('pip')),
    ],
  ])('brings a hidden chat back when the call %s', async (_, happen) => {
    h.width = 358;
    const { rerender } = render(ui());
    expect(screen.queryByTestId('message-list')).toBeNull();
    await happen();
    rerender(ui());
    expect(screen.getByTestId('message-list')).toBeInTheDocument();
    expect(chatButton()).toBeNull();
  });

  // The project's Communication tab, and the drawer opened over it.
  it('hides the chat only of the view that has the call', async () => {
    const both = (drawer: boolean) => (
      <MatrixCallPortalProvider>
        <ChatButton />
        <div data-testid="tab">
          <MatrixChatDrawer roomUuid="room-1" />
        </div>
        {drawer && (
          <div data-testid="drawer">
            <MatrixChatDrawer roomUuid="room-1" />
          </div>
        )}
      </MatrixCallPortalProvider>
    );
    const list = (view: string) =>
      within(screen.getByTestId(view)).queryByTestId('message-list');
    const { rerender } = render(both(false));
    await userEvent.click(screen.getByText('chat shown 3'));
    expect(list('tab')).toBeNull();

    rerender(both(true));
    expect(list('tab')).toBeInTheDocument();
    h.rooms = [{ uuid: 'room-1', state: 'active', unreadCount: 4 }];
    rerender(both(true));
    await userEvent.click(screen.getByText('chat shown 4'));
    expect(list('drawer')).toBeNull();
    expect(list('tab')).toBeInTheDocument();

    rerender(both(false));
    expect(list('tab')).toBeInTheDocument();
  });
});
