import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { matrixRoomsList } from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';
import { renderHookWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { readRoomLiveState, useAllMatrixRooms } from './useAllMatrixRooms';

const h = vi.hoisted(() => ({
  useAllRoomMemberNames: vi.fn<(...args: unknown[]) => Map<string, string>>(
    () => new Map(),
  ),
  matrixClient: { client: null, connectionState: 'idle' } as any,
}));

// waldur-js-client is auto-mocked globally (test/mocks/modal.js); just give the
// shared list call a resolved value here.
vi.mock('@/matrix/utils', () => ({ isMatrixChatEnabled: () => true }));
vi.mock('./useMatrixClient', () => ({
  useMatrixClient: () => h.matrixClient,
}));
vi.mock('./call/useAllRoomCallStates', () => ({
  useAllRoomCallStates: () => new Map(),
}));
vi.mock('./useRoomMemberNames', () => ({
  useAllRoomMemberNames: h.useAllRoomMemberNames,
}));

describe('useAllMatrixRooms — authentication gate', () => {
  beforeEach(() => {
    vi.mocked(matrixRoomsList).mockResolvedValue({ data: [] } as any);
  });

  afterEach(() => {
    vi.mocked(matrixRoomsList).mockReset();
  });

  // The rooms poll shares its query key with useMatrixAutoConnect, which is
  // already gated on the current user. Leaving this observer ungated forces the
  // shared query to fire anonymously during the OIDC login transition; its 401
  // then lands after the exchanged token is stored and bounces the user out.
  it('does not fetch the rooms list while unauthenticated', async () => {
    vi.mocked(useUser).mockReturnValue(null as any);

    renderHookWithProviders(() => useAllMatrixRooms());
    // Flush the mount effects so any query the hook scheduled would have fired.
    await Promise.resolve();

    expect(matrixRoomsList).not.toHaveBeenCalled();
  });

  it('fetches the rooms list once a user is present', async () => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-1' } as any);

    renderHookWithProviders(() => useAllMatrixRooms());

    await waitFor(() => expect(matrixRoomsList).toHaveBeenCalled());
  });
});

describe('useAllMatrixRooms — rosters of large rooms', () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-1' } as any);
    h.useAllRoomMemberNames.mockClear();
    vi.mocked(matrixRoomsList).mockResolvedValue({
      data: [
        { uuid: 'large', members_count: 11 },
        { uuid: 'small', members_count: 10 },
      ],
      response: { headers: new Headers() },
    } as any);
  });

  afterEach(() => {
    vi.mocked(matrixRoomsList).mockReset();
  });

  it('fetches none by default, as the call host runs on every page', async () => {
    const { result } = renderHookWithProviders(() => useAllMatrixRooms());

    await waitFor(() => expect(result.current.rooms).toHaveLength(2));
    expect(h.useAllRoomMemberNames).toHaveBeenLastCalledWith([], STALE_TIME);
  });

  it('fetches the rooms beyond the embedded members when asked to', async () => {
    const { result } = renderHookWithProviders(() =>
      useAllMatrixRooms({ resolveSenders: true }),
    );

    await waitFor(() => expect(result.current.rooms).toHaveLength(2));
    expect(h.useAllRoomMemberNames).toHaveBeenLastCalledWith(
      ['large'],
      STALE_TIME,
    );
  });
});

describe("useAllMatrixRooms — the user's default level", () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-1' } as any);
    vi.mocked(matrixRoomsList).mockResolvedValue({ data: [] } as any);
  });

  afterEach(() => {
    vi.mocked(matrixRoomsList).mockReset();
    h.matrixClient = { client: null, connectionState: 'idle' };
  });

  // The room list marks a room only where it differs from this.
  it('follows the default level as account data changes it', () => {
    let level = 'all';
    const listeners = new Map<string, () => void>();
    h.matrixClient = {
      connectionState: 'connected',
      client: {
        getRooms: () => [],
        getAccountData: (type: string) =>
          type === 'com.waldur.notification_level_default'
            ? { getContent: () => ({ level }) }
            : undefined,
        on: (event: string, fn: () => void) => listeners.set(event, fn),
        removeListener: vi.fn(),
      },
    };

    const { result } = renderHookWithProviders(() => useAllMatrixRooms());
    expect(result.current.defaultNotificationLevel).toBe('all');

    level = 'mentions';
    act(() => listeners.get('accountData')());
    expect(result.current.defaultNotificationLevel).toBe('mentions');
  });

  // Just invited, or not synced yet: it has no level of its own.
  it('gives a room the client has not got yet the default level', async () => {
    vi.mocked(matrixRoomsList).mockResolvedValue({
      data: [{ uuid: 'new', room_id: '!new:s' }],
      response: { headers: new Headers() },
    } as any);
    h.matrixClient = {
      connectionState: 'connected',
      client: {
        getRooms: () => [],
        getAccountData: () => ({ getContent: () => ({ level: 'all' }) }),
        on: vi.fn(),
        removeListener: vi.fn(),
      },
    };

    const { result } = renderHookWithProviders(() => useAllMatrixRooms());

    await waitFor(() => expect(result.current.rooms).toHaveLength(1));
    expect(result.current.rooms[0].notificationLevel).toBe('all');
  });
});

describe('readRoomLiveState — preview', () => {
  it('shows a notice, not the SDK error, for a failed decryption', () => {
    const event = {
      getType: () => 'm.room.message',
      getContent: () => ({
        msgtype: 'm.bad.encrypted',
        body: '** Unable to decrypt: DecryptionError: no session **',
      }),
      getSender: () => '@bob:server',
      getTs: () => 1000,
      isDecryptionFailure: () => true,
    };
    const room = {
      roomId: '!room:server',
      getUnreadNotificationCount: () => 0,
      getLiveTimeline: () => ({ getEvents: () => [event] }),
      getMember: () => null,
    };
    const client = { isInitialSyncComplete: () => false };

    const state = readRoomLiveState(
      client,
      room,
      '@me:server',
      'Me',
      new Map(),
    );

    expect(state.preview).toBe('Unable to decrypt this message.');
    expect(state.preview).not.toContain('DecryptionError');
  });
});

describe('readRoomLiveState — edits', () => {
  const event = (id: string, content: any, sender = '@bob:server') => ({
    getType: () => 'm.room.message',
    getId: () => id,
    getContent: () => content,
    getWireContent: () => content,
    getSender: () => sender,
    getTs: () => 1000,
    isRedacted: () => false,
    isState: () => false,
  });
  const preview = (events: any[]) =>
    readRoomLiveState(
      { isInitialSyncComplete: () => false },
      {
        roomId: '!room:server',
        getUnreadNotificationCount: () => 0,
        getLiveTimeline: () => ({ getEvents: () => events }),
        getMember: () => null,
      },
      '@me:server',
      'Me',
      new Map(),
    ).preview;
  const editOf = (body: string, sender?: string) =>
    event(
      `$edit-${body}`,
      {
        msgtype: 'm.text',
        body: `* ${body}`,
        'm.new_content': { msgtype: 'm.text', body },
        'm.relates_to': { rel_type: 'm.replace', event_id: '$orig' },
      },
      sender,
    );

  it("previews a message's valid edit, not the edit event", () => {
    const original = event('$orig', { msgtype: 'm.text', body: 'typo' });
    expect(preview([original, editOf('fixed')])).toBe('fixed');
  });

  it("ignores another sender's edit, even one the SDK applied", () => {
    const forged = editOf('forged', '@mallory:server');
    const original = {
      ...event('$orig', { msgtype: 'm.text', body: 'typo' }),
      // matrix-js-sdk's own aggregation, checked only for the sender.
      getContent: () => ({ msgtype: 'm.text', body: 'forged' }),
      getOriginalContent: () => ({ msgtype: 'm.text', body: 'typo' }),
      replacingEvent: () => forged,
    };
    expect(preview([original, forged])).toBe('typo');
  });
});
