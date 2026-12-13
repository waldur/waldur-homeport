import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  chatSessionBusy,
  untrustedSenderSessions,
  waitUntilBackedUp,
  watchUntrustedSenders,
} from './untrustedSenderRecovery';

const ROOM = '!r';
const SENDER = '@bob:example.com';

// Sent from device GONE, which the sender's device list no longer holds.
const makeEvent = (sessionId: string, reason: string | null) => ({
  getRoomId: () => ROOM,
  getSender: () => SENDER,
  getWireContent: () => ({ session_id: sessionId, device_id: 'GONE' }),
  decryptionFailureReason: reason,
});

const makeClient = (events: any[] = []) => {
  const listeners = new Map<string, (...args: any[]) => void>();
  return {
    listeners,
    getRooms: vi.fn(() => [
      { roomId: ROOM, getLiveTimeline: () => ({ getEvents: () => events }) },
    ]),
    getCrypto: vi.fn(() => ({
      getActiveSessionBackupVersion: vi.fn(() => Promise.resolve('1')),
    })),
    downloadKeysForUsers: vi.fn((): Promise<any> =>
      Promise.resolve({ device_keys: { [SENDER]: {} } }),
    ),
    http: { authedRequest: vi.fn(() => Promise.resolve({})) },
    on: vi.fn((name: string, fn: any) => listeners.set(name, fn)),
    removeListener: vi.fn((name: string) => listeners.delete(name)),
  } as any;
};

describe('untrustedSenderSessions', () => {
  it('finds only messages refused for their sender device', () => {
    const client = makeClient([
      makeEvent('s1', 'UNSIGNED_SENDER_DEVICE'),
      makeEvent('s2', 'UNKNOWN_SENDER_DEVICE'),
      makeEvent('s3', 'MEGOLM_UNKNOWN_INBOUND_SESSION_ID'),
      makeEvent('s1', 'UNSIGNED_SENDER_DEVICE'),
      makeEvent('s4', null),
    ]);

    expect(untrustedSenderSessions(client)).toEqual([
      { roomId: ROOM, sessionId: 's1', sender: SENDER, deviceId: 'GONE' },
      { roomId: ROOM, sessionId: 's2', sender: SENDER, deviceId: 'GONE' },
    ]);
  });
});

describe('waitUntilBackedUp', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits until the backup holds every session', async () => {
    const client = makeClient();
    client.http.authedRequest
      .mockRejectedValueOnce({ httpStatus: 404 })
      .mockResolvedValue({});

    const result = waitUntilBackedUp(
      client,
      [{ roomId: ROOM, sessionId: 'a/b' }],
      { isCurrent: () => true },
    );
    await vi.advanceTimersByTimeAsync(2000);

    await expect(result).resolves.toBe(true);
    expect(client.http.authedRequest).toHaveBeenCalledWith(
      'GET',
      '/room_keys/keys/!r/a%2Fb',
      { version: '1' },
      undefined,
      { prefix: '/_matrix/client/v3' },
    );
  });

  it('gives up when the backup never gets the key', async () => {
    const client = makeClient();
    client.http.authedRequest.mockRejectedValue({ httpStatus: 404 });

    const result = waitUntilBackedUp(
      client,
      [{ roomId: ROOM, sessionId: 's1' }],
      { isCurrent: () => true },
    );
    await vi.advanceTimersByTimeAsync(30_000);

    await expect(result).resolves.toBe(false);
  });

  it('gives up without an active backup', async () => {
    const client = makeClient();
    client.getCrypto.mockReturnValue({
      getActiveSessionBackupVersion: () => Promise.resolve(null),
    });

    await expect(
      waitUntilBackedUp(client, [{ roomId: ROOM, sessionId: 's1' }], {
        isCurrent: () => true,
      }),
    ).resolves.toBe(false);
    expect(client.http.authedRequest).not.toHaveBeenCalled();
  });

  it('stops once the session is no longer current', async () => {
    const client = makeClient();
    client.http.authedRequest.mockRejectedValue({ httpStatus: 404 });
    let current = true;

    const result = waitUntilBackedUp(
      client,
      [{ roomId: ROOM, sessionId: 's1' }],
      { isCurrent: () => current },
    );
    await vi.advanceTimersByTimeAsync(0);
    current = false;
    const calls = client.http.authedRequest.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(result).resolves.toBe(false);
    expect(client.http.authedRequest).toHaveBeenCalledTimes(calls);
  });
});

describe('watchUntrustedSenders', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('recovers a message that fails after setup', async () => {
    const events: any[] = [];
    const client = makeClient(events);
    const onRecover = vi.fn();

    watchUntrustedSenders(client, {
      tried: new Set(),
      isCurrent: () => true,
      isBusy: () => false,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(onRecover).not.toHaveBeenCalled();

    const failed = makeEvent('s1', 'UNSIGNED_SENDER_DEVICE');
    events.push(failed);
    client.listeners.get('Event.decrypted')!(failed);
    await vi.advanceTimersByTimeAsync(1000);

    expect(onRecover).toHaveBeenCalledTimes(1);
  });

  it('does not recover a session it already tried', async () => {
    const client = makeClient([makeEvent('s1', 'UNSIGNED_SENDER_DEVICE')]);
    const onRecover = vi.fn();

    watchUntrustedSenders(client, {
      tried: new Set(['s1']),
      isCurrent: () => true,
      isBusy: () => false,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(5000);

    expect(onRecover).not.toHaveBeenCalled();
    expect(client.http.authedRequest).not.toHaveBeenCalled();
  });

  it('leaves a session that ended before its check ran', async () => {
    const events: any[] = [];
    const client = makeClient(events);
    let current = true;

    watchUntrustedSenders(client, {
      tried: new Set(),
      isCurrent: () => current,
      isBusy: () => false,
      onRecover: vi.fn(),
    });
    await vi.advanceTimersByTimeAsync(0);
    const failed = makeEvent('s1', 'UNSIGNED_SENDER_DEVICE');
    events.push(failed);
    client.listeners.get('Event.decrypted')!(failed);
    current = false;
    await vi.advanceTimersByTimeAsync(1000);

    // A stopped client's crypto must not be touched.
    expect(client.getCrypto).not.toHaveBeenCalled();
    expect(client.downloadKeysForUsers).not.toHaveBeenCalled();
  });

  it('leaves a refusal from a device that still exists to the trust policy', async () => {
    const client = makeClient([makeEvent('s1', 'UNSIGNED_SENDER_DEVICE')]);
    client.downloadKeysForUsers.mockResolvedValue({
      device_keys: { [SENDER]: { GONE: {} } },
    });
    const onRecover = vi.fn();

    watchUntrustedSenders(client, {
      tried: new Set(),
      isCurrent: () => true,
      isBusy: () => false,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(5000);

    expect(onRecover).not.toHaveBeenCalled();
    expect(client.http.authedRequest).not.toHaveBeenCalled();
  });

  it('does not take an unanswered device query for a missing device', async () => {
    const client = makeClient([makeEvent('s1', 'UNSIGNED_SENDER_DEVICE')]);
    client.downloadKeysForUsers.mockResolvedValue({ device_keys: {} });
    const tried = new Set<string>();
    const onRecover = vi.fn();

    watchUntrustedSenders(client, {
      tried,
      isCurrent: () => true,
      isBusy: () => false,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(5000);

    expect(onRecover).not.toHaveBeenCalled();
    expect(tried.size).toBe(0);
  });

  it('holds the restart until a later refusal is backed up too', async () => {
    const events: any[] = [makeEvent('s1', 'UNSIGNED_SENDER_DEVICE')];
    const client = makeClient(events);
    const backedUp = new Set<string>();
    client.http.authedRequest.mockImplementation((_: string, path: string) =>
      backedUp.has(path.split('/').at(-1)!)
        ? Promise.resolve({})
        : Promise.reject({ httpStatus: 404 }),
    );
    const onRecover = vi.fn();

    watchUntrustedSenders(client, {
      tried: new Set(),
      isCurrent: () => true,
      isBusy: () => false,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(500);
    const late = makeEvent('s2', 'UNSIGNED_SENDER_DEVICE');
    events.push(late);
    client.listeners.get('Event.decrypted')!(late);
    backedUp.add('s1');
    await vi.advanceTimersByTimeAsync(6000);
    expect(onRecover).not.toHaveBeenCalled();

    backedUp.add('s2');
    await vi.advanceTimersByTimeAsync(2000);
    expect(onRecover).toHaveBeenCalledTimes(1);
  });

  it('waits until the chat is idle before recovering', async () => {
    const client = makeClient([makeEvent('s1', 'UNSIGNED_SENDER_DEVICE')]);
    const onRecover = vi.fn();
    let busy = true;

    watchUntrustedSenders(client, {
      tried: new Set(),
      isCurrent: () => true,
      isBusy: () => busy,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onRecover).not.toHaveBeenCalled();

    busy = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(onRecover).toHaveBeenCalledTimes(1);
  });

  it('still recovers after a send that starts during the last check', async () => {
    const events: any[] = [makeEvent('s1', 'UNSIGNED_SENDER_DEVICE')];
    const client = makeClient(events);
    const onRecover = vi.fn();
    let busy = true;

    watchUntrustedSenders(client, {
      tried: new Set(),
      isCurrent: () => true,
      isBusy: () => busy,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(0);
    // The last check asks about this one, and a send starts meanwhile.
    events.push(makeEvent('s2', 'UNSIGNED_SENDER_DEVICE'));
    client.downloadKeysForUsers.mockImplementation(() => {
      busy = true;
      return Promise.resolve({ device_keys: { [SENDER]: { GONE: {} } } });
    });
    busy = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(onRecover).not.toHaveBeenCalled();

    client.downloadKeysForUsers.mockResolvedValue({
      device_keys: { [SENDER]: { GONE: {} } },
    });
    busy = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(onRecover).toHaveBeenCalledTimes(1);
  });

  it('swallows a crypto failure during the check', async () => {
    const client = makeClient([makeEvent('s1', 'UNSIGNED_SENDER_DEVICE')]);
    client.getCrypto.mockReturnValue({
      getActiveSessionBackupVersion: () =>
        Promise.reject(new Error('null pointer passed to rust')),
    });
    const onRecover = vi.fn();
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);

    watchUntrustedSenders(client, {
      tried: new Set(),
      isCurrent: () => true,
      isBusy: () => false,
      onRecover,
    });
    await vi.advanceTimersByTimeAsync(1000);
    process.off('unhandledRejection', unhandled);

    expect(onRecover).not.toHaveBeenCalled();
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe('chatSessionBusy', () => {
  const room = (overrides: any = {}) => ({
    getPendingEvents: () => [],
    getVersion: () => '10',
    currentState: { getStateEvents: () => null },
    ...overrides,
  });
  const client = (rooms: any[], uploads: any[] = []) =>
    ({
      getRooms: () => rooms,
      getCurrentUploads: () => uploads,
      getUserId: () => '@me:example.com',
      getDeviceId: () => 'DEV',
    }) as any;

  it('is busy while a file is uploading', () => {
    expect(chatSessionBusy(client([room()], [{ loaded: 0, total: 1 }]))).toBe(
      true,
    );
  });

  it('is busy while a message is being sent', () => {
    expect(
      chatSessionBusy(
        client([room({ getPendingEvents: () => [{ status: 'encrypting' }] })]),
      ),
    ).toBe(true);
  });

  it('is idle when the only unsent message failed', () => {
    const getPendingEvents = () => [{ status: 'not_sent' }];
    expect(chatSessionBusy(client([room({ getPendingEvents })]))).toBe(false);
  });

  it('is busy while this device is in a call', () => {
    const getStateEvents = vi.fn((type: string, key: string) =>
      type === 'org.matrix.msc3401.call.member' &&
      key === '_@me:example.com_DEV_m.call'
        ? { getContent: () => ({ application: 'm.call' }) }
        : null,
    );
    expect(
      chatSessionBusy(client([room({ currentState: { getStateEvents } })])),
    ).toBe(true);
  });

  it('is idle after this device left the call', () => {
    const getStateEvents = () => ({ getContent: () => ({}) });
    expect(
      chatSessionBusy(client([room({ currentState: { getStateEvents } })])),
    ).toBe(false);
  });
});
