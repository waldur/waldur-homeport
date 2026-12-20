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
  const accepting = () =>
    fetchFn.mockImplementation(() => Promise.resolve(answered('$sent')));
  // Not a lost connection: the SDK retries that for half a minute first.
  const refusal = () =>
    new Response(JSON.stringify({ errcode: 'M_FORBIDDEN' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  const refusing = () =>
    fetchFn.mockImplementation(() => Promise.resolve(refusal()));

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
    refusing();
    await expect(client.sendTextMessage(ROOM, 'one')).rejects.toThrow();
    expect(room.getPendingEvents()).toHaveLength(0);

    accepting();
    await expect(client.sendTextMessage(ROOM, 'one')).resolves.toHaveProperty(
      'event_id',
    );
  });

  it('lets the room send again after a message failed to encrypt', async () => {
    accepting();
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
    refusing();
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

    accepting();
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
    refusing();
    await expect(client.redactEvent(ROOM, '$msg')).rejects.toThrow();
    expect(message.isRedacted()).toBe(false);
  });

  it('fails what waited behind a failed message too, and then sends again', async () => {
    let respond: (response: Response) => void;
    fetchFn.mockImplementationOnce(
      () => new Promise((resolve) => (respond = resolve)),
    );
    const first = client.sendTextMessage(ROOM, 'first');
    const second = client.sendTextMessage(ROOM, 'second');
    const outcomes = Promise.allSettled([first, second]);
    await vi.waitFor(() => expect(fetchFn).toHaveBeenCalledOnce());
    refusing();
    respond(refusal());

    expect((await outcomes).map(({ status }) => status)).toEqual([
      'rejected',
      'rejected',
    ]);
    expect(room.getPendingEvents()).toHaveLength(0);

    accepting();
    await expect(client.sendTextMessage(ROOM, 'third')).resolves.toHaveProperty(
      'event_id',
    );
  });
});
