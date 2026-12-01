import { EventEmitter } from 'events';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ASK_DELAY_MS } from './askEvents';
import {
  AskNotice,
  AskNoticeKind,
  AskSink,
  startAskPipeline,
} from './askPipeline';
import { CALL_MEMBER_EVENT } from './call/callMembership';

const ME = '@me:x';
const BOT = '@assistant:x';
const ROOM_ID = '!r:x';

const WALDUR_ROOM = {
  uuid: 'room-uuid',
  room_id: ROOM_ID,
  scope_name: 'Project X',
  room_name: 'Project X chat',
  bot_user_id: BOT,
} as any;

const makeEvent = (id: string, sender = '@alice:x') =>
  ({
    getId: () => id,
    getLocalAge: () => 0,
    getSender: () => sender,
    sender: { name: 'Alice' },
    getType: () => 'm.room.message',
    isRedacted: () => false,
    isDecryptionFailure: () => false,
    getContent: () => ({ body: 'hi', 'm.mentions': { user_ids: [ME] } }),
  }) as any;

// A per-device call membership (MSC4143); `{}` once the device has left.
const makeCallMember = (
  id: string,
  sender = '@alice:x',
  { device = 'DEV', joined = true } = {},
) => {
  const ts = Date.now();
  return {
    getId: () => id,
    getLocalAge: () => 0,
    getSender: () => sender,
    sender: { name: 'Alice' },
    getType: () => CALL_MEMBER_EVENT,
    getStateKey: () => `_${sender}_${device}_m.call`,
    getTs: () => ts,
    isRedacted: () => false,
    isDecryptionFailure: () => false,
    getContent: () =>
      joined ? { device_id: device, application: 'm.call' } : {},
  } as any;
};

const makeSink = (): AskSink => ({
  notice: vi.fn(),
  read: vi.fn(),
  redacted: vi.fn(),
  levelsChanged: vi.fn(),
  visible: vi.fn(),
});

const noticedKinds = (sink: AskSink): AskNoticeKind[] =>
  vi.mocked(sink.notice).mock.calls.map(([notice]) => notice.kind);

describe('startAskPipeline', () => {
  let client: any;
  let room: any;
  let sink: AskSink;

  const start = () =>
    startAskPipeline(
      client,
      ME,
      (roomId) => (roomId === ROOM_ID ? WALDUR_ROOM : undefined),
      sink,
    );

  const emitTimeline = (event: any) =>
    client.emit('Room.timeline', event, room, false, false, {
      liveEvent: true,
    });

  beforeEach(() => {
    vi.useFakeTimers();
    room = {
      roomId: ROOM_ID,
      hasUserReadEvent: vi.fn(() => false),
      getAccountData: vi.fn(() => undefined),
      // The room's call member state, which includes the live event.
      callMembers: [] as any[],
      currentState: {
        getStateEvents: vi.fn((type: string) =>
          type === CALL_MEMBER_EVENT ? room.callMembers : [],
        ),
      },
    };
    client = Object.assign(new EventEmitter(), {
      isInitialSyncComplete: () => true,
      // No level for all rooms picked: rooms follow Mentions.
      getAccountData: vi.fn(() => undefined),
      getPushActionsForEvent: vi.fn(() => ({
        notify: true,
        tweaks: { highlight: true },
      })),
      pushRules: { global: { override: [] } },
      getRoomPushRule: vi.fn(() => null),
      getRoom: vi.fn(() => room),
    });
    sink = makeSink();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('emits a mention notice after the delay', () => {
    start();
    const event = makeEvent('$e1');
    emitTimeline(event);
    expect(sink.notice).not.toHaveBeenCalled();

    vi.advanceTimersByTime(ASK_DELAY_MS);
    expect(noticedKinds(sink)).toEqual(['mention']);
    const notice: AskNotice = {
      roomId: ROOM_ID,
      event,
      kind: 'mention',
      waldurRoom: WALDUR_ROOM,
      senderName: 'Alice',
    };
    expect(sink.notice).toHaveBeenCalledWith(notice);
  });

  // Operators can rename the bot, so its localpart need not end in -bot.
  it("skips the bot's own event", () => {
    start();
    emitTimeline(makeEvent('$e1', BOT));
    vi.advanceTimersByTime(ASK_DELAY_MS);
    expect(sink.notice).not.toHaveBeenCalled();
  });

  it('skips an event already read', () => {
    start();
    emitTimeline(makeEvent('$e1'));
    room.hasUserReadEvent.mockReturnValue(true);
    vi.advanceTimersByTime(ASK_DELAY_MS);
    expect(room.hasUserReadEvent).toHaveBeenCalledWith(ME, '$e1');
    expect(sink.notice).not.toHaveBeenCalled();
  });

  it('stop removes listeners', () => {
    const removeListener = vi.spyOn(client, 'removeListener');
    const stop = start();
    emitTimeline(makeEvent('$e1'));

    stop();
    vi.advanceTimersByTime(ASK_DELAY_MS);

    ['Room.timeline', 'Room.receipt', 'Room.redaction', 'accountData'].forEach(
      (name) => {
        expect(removeListener).toHaveBeenCalledWith(name, expect.any(Function));
        expect(client.listenerCount(name)).toBe(0);
      },
    );
    expect(sink.notice).not.toHaveBeenCalled();
  });
  describe('call start', () => {
    const setRoomLevel = (level: string) =>
      room.getAccountData.mockReturnValue({ getContent: () => ({ level }) });

    // The SDK updates the room state before the timeline event is emitted.
    const emitCallMember = (event: any) => {
      room.callMembers = [
        ...room.callMembers.filter(
          (e: any) => e.getStateKey() !== event.getStateKey(),
        ),
        event,
      ];
      emitTimeline(event);
    };

    it('notices a call started in a room set to All', () => {
      setRoomLevel('all');
      start();
      emitCallMember(makeCallMember('$c1'));
      vi.advanceTimersByTime(ASK_DELAY_MS);
      expect(noticedKinds(sink)).toEqual(['call']);
    });

    // A call start is no ask: like a plain message, Mentions leaves it out.
    it('leaves it out in a room set to Mentions', () => {
      start();
      emitCallMember(makeCallMember('$c1'));
      vi.advanceTimersByTime(ASK_DELAY_MS);
      expect(sink.notice).not.toHaveBeenCalled();
    });

    it('leaves out someone joining a call already going', () => {
      setRoomLevel('all');
      room.callMembers = [makeCallMember('$c0', '@bob:x')];
      start();
      emitCallMember(makeCallMember('$c1'));
      vi.advanceTimersByTime(ASK_DELAY_MS);
      expect(sink.notice).not.toHaveBeenCalled();
    });

    it('leaves out my own call', () => {
      setRoomLevel('all');
      start();
      emitCallMember(makeCallMember('$c1', ME));
      vi.advanceTimersByTime(ASK_DELAY_MS);
      expect(sink.notice).not.toHaveBeenCalled();
    });

    it('leaves out a call that ended before the delay', () => {
      setRoomLevel('all');
      start();
      emitCallMember(makeCallMember('$c1'));
      emitCallMember(makeCallMember('$c2', '@alice:x', { joined: false }));
      vi.advanceTimersByTime(ASK_DELAY_MS);
      expect(sink.notice).not.toHaveBeenCalled();
    });
  });
});
