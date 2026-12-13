import { act, render, waitFor } from '@testing-library/react';
import { FC, useContext } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { matrixRoomsOpen, matrixSession } from 'waldur-js-client';

import { useUser } from '@/workspace/hooks';

const h = vi.hoisted(() => ({
  client: null as any,
  createClient: vi.fn(),
}));

vi.mock('matrix-js-sdk', () => {
  class TokenRefreshLogoutError extends Error {}
  class MemoryStore {}
  return {
    createClient: h.createClient,
    MemoryStore,
    TokenRefreshLogoutError,
    ClientEvent: { Sync: 'sync' },
    HttpApiEvent: { SessionLoggedOut: 'Session.logged_out' },
    PendingEventOrdering: { Detached: 'detached' },
  };
});

vi.mock('./crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./crypto')>();
  return {
    ...actual,
    startCrypto: vi.fn(),
    setUpEncryption: vi.fn(),
    resetEncryption: vi.fn(),
    importRecoveryKey: vi.fn(),
  };
});

import {
  CryptoConflict,
  CryptoSessionEnded,
  importRecoveryKey,
  resetEncryption,
  setUpEncryption,
  startCrypto,
} from './crypto';
import { MatrixChatContext } from './MatrixChatContext';
import { MatrixChatProvider } from './MatrixChatProvider';
import { MatrixChatContextValue } from './types';

const SESSION = {
  homeserver_url: 'https://chat.example.com',
  matrix_user_id: '@alice:example.com',
  device_id: 'WALDUR_WEB_A',
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  expires_in_ms: 300000,
  recovery_key: null,
};

const makeClient = () => {
  const handlers: Record<string, (...args: any[]) => void> = {};
  return {
    handlers,
    on: vi.fn((event: string, handler: any) => {
      handlers[event] = handler;
    }),
    removeListener: vi.fn(),
    removeAllListeners: vi.fn(),
    startClient: vi.fn(),
    stopClient: vi.fn(),
    logout: vi.fn(() => Promise.resolve()),
    getRoom: vi.fn(() => ({ getMyMembership: () => 'join' })),
    joinRoom: vi.fn(),
    getRooms: vi.fn((): any[] => []),
    getCrypto: vi.fn(() => ({
      getActiveSessionBackupVersion: () => Promise.resolve('1'),
    })),
    // The sender's device list no longer holds the device it sent from.
    downloadKeysForUsers: vi.fn(() =>
      Promise.resolve({ device_keys: { '@bob:example.com': {} } }),
    ),
    getUserId: vi.fn(() => '@alice:example.com'),
    getDeviceId: vi.fn(() => 'WALDUR_WEB_A'),
    getCurrentUploads: vi.fn((): any[] => []),
    http: { authedRequest: vi.fn((): Promise<unknown> => Promise.resolve({})) },
  };
};

// A room holding a message refused because its sender's device is gone.
const failingRoom = (sessionId: string) => ({
  roomId: '!room:example.com',
  getPendingEvents: () => [],
  getVersion: () => '10',
  currentState: { getStateEvents: () => null },
  getLiveTimeline: () => ({
    getEvents: () => [
      {
        getRoomId: () => '!room:example.com',
        getSender: () => '@bob:example.com',
        getWireContent: () => ({ session_id: sessionId, device_id: 'GONE' }),
        decryptionFailureReason: 'UNSIGNED_SENDER_DEVICE',
      },
    ],
  }),
});

let ctx: MatrixChatContextValue;
const Probe: FC = () => {
  ctx = useContext(MatrixChatContext);
  return null;
};

const connectAndSync = async () => {
  render(
    <MatrixChatProvider>
      <Probe />
    </MatrixChatProvider>,
  );
  await act(() => ctx.connect('room-uuid'));
  await act(async () => {
    await h.client.handlers.sync('PREPARED');
  });
};

describe('MatrixChatProvider encryption', () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'user-1' } as any);
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      return h.client;
    });
    vi.mocked(matrixSession).mockResolvedValue({ data: SESSION } as any);
    vi.mocked(matrixRoomsOpen).mockResolvedValue({
      data: { room_id: '!room:example.com' },
    } as any);
    vi.mocked(startCrypto).mockResolvedValue(undefined);
    vi.mocked(setUpEncryption).mockResolvedValue('ready');
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts crypto before syncing and sets it up after the first sync', async () => {
    await connectAndSync();

    expect(vi.mocked(startCrypto).mock.invocationCallOrder[0]).toBeLessThan(
      h.client.startClient.mock.invocationCallOrder[0],
    );
    expect(h.createClient).toHaveBeenCalledWith(
      expect.objectContaining({
        cryptoCallbacks: expect.objectContaining({
          getSecretStorageKey: expect.any(Function),
        }),
      }),
    );
    expect(setUpEncryption).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(ctx.cryptoState).toBe('ready'));
  });

  it('gives each client a fetch that defers the dehydrated device upload after rehydration', async () => {
    await connectAndSync();
    const { fetchFn } = h.createClient.mock.calls[0][0];
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetchMock);
    const upload = () =>
      fetchFn(
        'https://chat.example.com/_matrix/client/unstable/org.matrix.msc3814.v1/dehydrated_device',
        { method: 'PUT', body: '{}' },
      );

    await upload();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    h.client.handlers['dehydration.RehydrationProgress'](1, 1);
    expect((await upload()).status).toBe(409);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => ctx.disconnect());
    expect(h.client.removeListener).toHaveBeenCalledWith(
      'dehydration.RehydrationProgress',
      expect.any(Function),
    );
  });

  it('keeps chatting without encryption when crypto cannot start', async () => {
    vi.mocked(startCrypto).mockRejectedValue(new Error('CSP blocked wasm'));

    await connectAndSync();

    expect(ctx.cryptoState).toBe('error');
    expect(h.client.startClient).toHaveBeenCalled();
    expect(setUpEncryption).not.toHaveBeenCalled();
    expect(ctx.connectionState).toBe('connected');
  });

  it('reports a locked identity', async () => {
    vi.mocked(setUpEncryption).mockResolvedValue('locked');

    await connectAndSync();

    await waitFor(() => expect(ctx.cryptoState).toBe('locked'));
  });

  it('starts a new session when another window finished setting up', async () => {
    vi.mocked(setUpEncryption)
      .mockRejectedValueOnce(new CryptoConflict('set_up'))
      .mockResolvedValue('ready');

    await connectAndSync();

    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(2));
    expect(matrixSession).toHaveBeenCalledTimes(2);
  });

  it('asks again once the other window lease runs out', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.mocked(setUpEncryption)
      .mockRejectedValueOnce(new CryptoConflict('in_progress', 5))
      .mockResolvedValue('ready');

    await connectAndSync();
    expect(setUpEncryption).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    expect(setUpEncryption).toHaveBeenCalledTimes(2);
    expect(ctx.cryptoState).toBe('ready');
  });

  it('waits for the encryption setup before stopping the client', async () => {
    let finish: (state: 'ready') => void = () => undefined;
    vi.mocked(setUpEncryption).mockImplementation(
      () => new Promise((resolve) => (finish = resolve)),
    );
    await connectAndSync();
    const client = h.client;

    act(() => ctx.disconnect());
    expect(client.stopClient).not.toHaveBeenCalled();

    await act(async () => {
      finish('ready');
      await Promise.resolve();
    });
    expect(client.stopClient).toHaveBeenCalled();
  });

  it('resets a locked identity on request', async () => {
    vi.mocked(setUpEncryption).mockResolvedValue('locked');
    vi.mocked(resetEncryption).mockResolvedValue(undefined);
    await connectAndSync();
    await waitFor(() => expect(ctx.cryptoState).toBe('locked'));

    await act(() => ctx.resetCryptoIdentity());

    expect(resetEncryption).toHaveBeenCalledWith(h.client, expect.anything());
    expect(ctx.cryptoState).toBe('ready');
  });

  it('unlocks a locked identity with the key the user brings', async () => {
    vi.mocked(setUpEncryption).mockResolvedValue('locked');
    vi.mocked(importRecoveryKey).mockResolvedValue(undefined);
    await connectAndSync();
    await waitFor(() => expect(ctx.cryptoState).toBe('locked'));

    await act(() => ctx.importCryptoRecoveryKey('EsTA XFpR'));

    expect(importRecoveryKey).toHaveBeenCalledWith(
      h.client,
      expect.anything(),
      'EsTA XFpR',
    );
    expect(ctx.cryptoState).toBe('ready');
  });

  it('stays locked when the key the user brings is refused', async () => {
    vi.mocked(setUpEncryption).mockResolvedValue('locked');
    vi.mocked(importRecoveryKey).mockRejectedValue(new Error('wrong key'));
    await connectAndSync();
    await waitFor(() => expect(ctx.cryptoState).toBe('locked'));

    await act(async () => {
      await expect(ctx.importCryptoRecoveryKey('EsTA XFpR')).rejects.toThrow(
        'wrong key',
      );
    });

    expect(ctx.cryptoState).toBe('locked');
  });

  it('fails an import once the session has ended, rather than seem to succeed', async () => {
    vi.mocked(setUpEncryption).mockResolvedValue('locked');
    await connectAndSync();
    await waitFor(() => expect(ctx.cryptoState).toBe('locked'));
    const importKey = ctx.importCryptoRecoveryKey;
    act(() => ctx.disconnect());

    await expect(importKey('EsTA XFpR')).rejects.toBeInstanceOf(
      CryptoSessionEnded,
    );
    expect(importRecoveryKey).not.toHaveBeenCalled();
  });

  it('restarts for another window at most once a minute', async () => {
    vi.mocked(setUpEncryption).mockRejectedValue(new CryptoConflict('set_up'));

    await connectAndSync();
    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(2));
    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });

    await waitFor(() => expect(ctx.cryptoState).toBe('error'));
    expect(h.createClient).toHaveBeenCalledTimes(2);
  });

  it('restarts when another window set encryption up while this one waited', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.mocked(setUpEncryption)
      .mockRejectedValueOnce(new CryptoConflict('in_progress', 5))
      .mockResolvedValueOnce('locked')
      .mockResolvedValue('ready');

    await connectAndSync();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });

    // Not a false "locked": a new session brings the other window's key.
    expect(h.createClient).toHaveBeenCalledTimes(2);
    expect(ctx.cryptoState).not.toBe('locked');
  });

  it('stops a client whose encryption setup hangs, after a bounded wait', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.mocked(setUpEncryption).mockImplementation(() => new Promise(() => {}));
    await connectAndSync();
    const client = h.client;
    client.http = { abort: vi.fn() };
    client.syncApi = { stop: vi.fn() };

    act(() => ctx.disconnect());
    expect(client.syncApi.stop).toHaveBeenCalled();
    expect(client.http.abort).toHaveBeenCalled();
    expect(client.stopClient).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(client.stopClient).toHaveBeenCalled();
  });

  it('starts a new session when a message from a signed-out device is in the backup', async () => {
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      return h.client;
    });

    await connectAndSync();

    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(2));
  });

  it('marks the restart as a recovery until the new session has the room', async () => {
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      return h.client;
    });

    await connectAndSync();
    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(2));
    expect(ctx.recovering).toBe(true);

    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });

    await waitFor(() => expect(ctx.recovering).toBe(false));
  });

  it('ends the recovery when the Waldur user changes during it', async () => {
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      return h.client;
    });
    const { rerender } = render(
      <MatrixChatProvider>
        <Probe />
      </MatrixChatProvider>,
    );
    await act(() => ctx.connect('room-uuid'));
    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });
    await waitFor(() => expect(ctx.recovering).toBe(true));

    vi.mocked(useUser).mockReturnValue({ uuid: 'user-2' } as any);
    rerender(
      <MatrixChatProvider>
        <Probe />
      </MatrixChatProvider>,
    );

    expect(ctx.recovering).toBe(false);
  });

  it('keeps no room on screen when the background session restarts', async () => {
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      return h.client;
    });
    render(
      <MatrixChatProvider>
        <Probe />
      </MatrixChatProvider>,
    );
    await act(() => ctx.connect('room-uuid', { activate: false }));
    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });

    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(2));
    expect(ctx.recovering).toBe(false);
  });

  it('waits a minute before restarting again for another message', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    let sessions = 0;
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      sessions += 1;
      h.client.getRooms.mockReturnValue([failingRoom(`s${sessions}`)]);
      return h.client;
    });

    await connectAndSync();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(h.createClient).toHaveBeenCalledTimes(2);
    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(h.createClient).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(35_000);
    });
    expect(h.createClient).toHaveBeenCalledTimes(3);
  });

  it('restarts only once the old dehydrated device is replaced', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      return h.client;
    });
    // This session read room keys from the old dehydrated device, which
    // stays until they are backed up: a session started before then would
    // read the refused key from it again.
    vi.mocked(setUpEncryption).mockImplementation(() => {
      h.client.handlers['dehydration.RehydrationProgress'](1, 1);
      return Promise.resolve('ready');
    });

    await connectAndSync();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(h.createClient).toHaveBeenCalledTimes(1);
  });

  it('does not restart again for the same message', async () => {
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      return h.client;
    });

    await connectAndSync();
    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(2));
    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });
    await waitFor(() => expect(ctx.cryptoState).toBe('ready'));

    expect(h.createClient).toHaveBeenCalledTimes(2);
  });

  it('keeps the session when no message was refused for its sender', async () => {
    await connectAndSync();
    await waitFor(() => expect(ctx.cryptoState).toBe('ready'));

    expect(h.client.http.authedRequest).not.toHaveBeenCalled();
    expect(h.createClient).toHaveBeenCalledTimes(1);
  });

  it('keeps the session while the backup lacks the key', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      h.client.http.authedRequest.mockRejectedValue({ httpStatus: 404 });
      return h.client;
    });

    await connectAndSync();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    expect(h.client.http.authedRequest).toHaveBeenCalled();
    expect(h.createClient).toHaveBeenCalledTimes(1);
  });

  it('tries the same message again for the next Waldur user', async () => {
    h.createClient.mockImplementation(() => {
      h.client = makeClient();
      h.client.getRooms.mockReturnValue([failingRoom('s1')]);
      return h.client;
    });
    const { rerender } = render(
      <MatrixChatProvider>
        <Probe />
      </MatrixChatProvider>,
    );
    await act(() => ctx.connect('room-uuid'));
    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });
    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(2));

    vi.mocked(useUser).mockReturnValue({ uuid: 'user-2' } as any);
    rerender(
      <MatrixChatProvider>
        <Probe />
      </MatrixChatProvider>,
    );
    await act(() => ctx.connect('room-uuid'));
    await act(async () => {
      await h.client.handlers.sync('PREPARED');
    });

    await waitFor(() => expect(h.createClient).toHaveBeenCalledTimes(4));
  });
});
