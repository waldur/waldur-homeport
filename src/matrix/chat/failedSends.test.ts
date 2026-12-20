import {
  createClient,
  MatrixClient,
  MatrixEvent,
  PendingEventOrdering,
  Room,
} from 'matrix-js-sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { dropFailedSends } from './failedSends';

const ROOM = '!room:s';
const ME = '@me:s';

// The real client: which sends it refuses is what is tested here.
describe('dropFailedSends', () => {
  const fetchFn = vi.fn();
  let client: MatrixClient;
  let room: Room;

  const answered = (eventId: string) =>
    new Response(JSON.stringify({ event_id: eventId }), {
      headers: { 'Content-Type': 'application/json' },
    });
  const online = () =>
    fetchFn.mockImplementation(() => Promise.resolve(answered('$sent')));
  const offline = () =>
    fetchFn.mockRejectedValue(new TypeError('Failed to fetch'));

  beforeEach(() => {
    fetchFn.mockReset();
    client = createClient({
      baseUrl: 'https://chat.example.com',
      userId: ME,
      deviceId: 'WEB',
      accessToken: 'token',
      fetchFn,
    });
    room = new Room(ROOM, client, ME, {
      pendingEventOrdering: PendingEventOrdering.Detached,
    });
    client.store.storeRoom(room);
    client['reEmitter'].reEmit(room, ['Room.localEchoUpdated' as any]);
    dropFailedSends(client);
  });

  it('lets the room send again after a failed message', async () => {
    offline();
    await expect(client.sendTextMessage(ROOM, 'one')).rejects.toThrow();
    expect(room.getPendingEvents()).toHaveLength(0);

    online();
    await expect(client.sendTextMessage(ROOM, 'one')).resolves.toHaveProperty(
      'event_id',
    );
  });

  it('lets the room send again after a message failed to encrypt', async () => {
    online();
    vi.spyOn(room, 'hasEncryptionStateEvent').mockReturnValue(true);
    const encryptEvent = vi.fn().mockRejectedValueOnce(new Error('no session'));
    client['cryptoBackend'] = { encryptEvent } as any;
    await expect(client.sendTextMessage(ROOM, 'one')).rejects.toThrow(
      'no session',
    );
    expect(fetchFn).not.toHaveBeenCalled();
    expect(room.getPendingEvents()).toHaveLength(0);

    encryptEvent.mockResolvedValue(undefined);
    await expect(client.sendTextMessage(ROOM, 'one')).resolves.toHaveProperty(
      'event_id',
    );
  });

  it('does not let a failed reaction hold up messages', async () => {
    offline();
    await expect(
      client.sendEvent(
        ROOM,
        'm.reaction' as any,
        {
          'm.relates_to': {
            rel_type: 'm.annotation',
            event_id: '$msg',
            key: '👍',
          },
        } as any,
      ),
    ).rejects.toThrow();

    online();
    await expect(client.sendTextMessage(ROOM, 'hi')).resolves.toHaveProperty(
      'event_id',
    );
  });

  it('brings back a message whose deletion failed', async () => {
    const message = new MatrixEvent({
      event_id: '$msg',
      room_id: ROOM,
      sender: ME,
      type: 'm.room.message',
      origin_server_ts: 1,
      content: { msgtype: 'm.text', body: 'hello' },
    });
    await room.addLiveEvents([message], { addToState: false });
    offline();
    await expect(client.redactEvent(ROOM, '$msg')).rejects.toThrow();
    expect(message.isRedacted()).toBe(false);
  });

  it('fails what waited behind a failed message too, and then sends again', async () => {
    let fail: (error: Error) => void;
    fetchFn.mockImplementationOnce(
      () => new Promise((_resolve, reject) => (fail = reject)),
    );
    const first = client.sendTextMessage(ROOM, 'first');
    const second = client.sendTextMessage(ROOM, 'second');
    const outcomes = Promise.allSettled([first, second]);
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledOnce());
    offline();
    fail(new TypeError('Failed to fetch'));

    expect((await outcomes).map(({ status }) => status)).toEqual([
      'rejected',
      'rejected',
    ]);
    expect(room.getPendingEvents()).toHaveLength(0);

    online();
    await expect(client.sendTextMessage(ROOM, 'third')).resolves.toHaveProperty(
      'event_id',
    );
  });
});
