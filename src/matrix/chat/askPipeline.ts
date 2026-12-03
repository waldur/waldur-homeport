import type {
  IRoomTimelineData,
  MatrixClient,
  MatrixEvent,
  Room,
} from 'matrix-js-sdk';
import type { MatrixRoom } from 'waldur-js-client';

import {
  ASK_DELAY_MS,
  ASK_MAX_EVENT_AGE_MS,
  AskKind,
  getAskKind,
  isCallGoing,
  isCallStart,
  isNewMessage,
  isWelcome,
} from './askEvents';
import {
  getRoomNotificationLevel,
  RoomNotificationLevel,
} from './notificationLevel';
import { resolveMemberName } from './utils';

export type AskNoticeKind = 'mention' | 'room' | 'message' | 'call' | 'welcome';

export interface AskNotice {
  roomId: string;
  event: MatrixEvent;
  kind: AskNoticeKind;
  waldurRoom: MatrixRoom;
  senderName: string;
}

export interface AskSink {
  notice(notice: AskNotice): void; // passed the delay, decryption, read and level checks
  read(roomId: string, room: Room): void; // a receipt arrived
  redacted(roomId: string, redactedEventId: string): void;
  levelsChanged(): void; // push rules or account data changed
  visible(): void; // the document turned visible
  // After the welcomes that shared one delay have all been passed to notice:
  // a burst collapses into one toast only when seen as a whole.
  welcomesDone?(): void;
}

/** Stops listening and clears the timers when called. */
export interface AskPipeline {
  (): void;
  // The Waldur room list is no Matrix event: the view calls this after the
  // login, and for a room listed only after its events arrived.
  scanWelcomes(roomIds: Iterable<string>): void;
}

// A call start counts as a message: not an ask, so only rooms set to All.
type AskOrMessage = AskKind | 'message' | 'call';

// Still encrypted, or failed for now: a failed attempt is retried when the
// room key arrives later, and the SDK emits Event.decrypted again.
const isUndecrypted = (event: MatrixEvent) =>
  event.getType() === 'm.room.encrypted' || event.isDecryptionFailure();

// The Waldur name, as in the timeline: any member can change their Matrix
// display name. Rooms over the member embed cap list only some members.
const senderName = (event: MatrixEvent, waldurRoom: MatrixRoom) =>
  resolveMemberName(
    event.getSender() ?? '',
    new Map(
      (waldurRoom.members ?? []).map((m) => [
        m.matrix_user_id,
        m.user_full_name,
      ]),
    ),
    event.sender?.name,
  );

// Mute silences everything; a plain message is toasted only in a room set
// to All.
export const levelAllows = (level: RoomNotificationLevel, isAsk: boolean) =>
  level === 'all' || (level === 'mentions' && isAsk);

/**
 * Decides which events in Waldur rooms ask for the user's attention: a
 * mention, a reply or an admin's `@room` that is still unread a moment later,
 * every other message in a room set to All, and the room bot's welcome. Runs
 * for one connection; `welcomed` holds the welcome event ids handled this
 * session, so pass the same set across reconnects.
 */
export function startAskPipeline(
  client: MatrixClient,
  userId: string,
  getWaldurRoom: (roomId: string) => MatrixRoom | undefined,
  sink: AskSink,
  welcomed = new Set<string>(),
): AskPipeline {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const awaitingDecryption = new Map<MatrixEvent, () => void>();
  // Welcomes share one delay, so a burst collapses before any of them shows.
  const welcomeBatch = new Map<MatrixEvent, Room>();
  let welcomeTimer: ReturnType<typeof setTimeout> | undefined;

  // The ask checks that apply to the welcome; the sink shows it.
  const checkWelcome = (event: MatrixEvent, room: Room) => {
    const eventId = event.getId();
    const waldurRoom = getWaldurRoom(room.roomId);
    if (!waldurRoom || welcomed.has(eventId)) return;
    welcomed.add(eventId);
    if (!isWelcome(event, waldurRoom.bot_user_id, userId)) return;
    if (room.hasUserReadEvent(userId, eventId)) return;
    if (getRoomNotificationLevel(client, room.roomId) === 'mute') return;
    sink.notice({
      roomId: room.roomId,
      event,
      kind: 'welcome',
      waldurRoom,
      senderName: senderName(event, waldurRoom),
    });
  };

  const flushWelcomes = () => {
    timers.delete(welcomeTimer);
    welcomeTimer = undefined;
    welcomeBatch.forEach((room, event) => checkWelcome(event, room));
    welcomeBatch.clear();
    sink.welcomesDone?.();
  };

  const checkAsk = (event: MatrixEvent, room: Room, kind: AskOrMessage) => {
    const eventId = event.getId();
    // Checked here rather than on arrival: a room joined moments ago is
    // listed only once the room list refetch lands.
    const waldurRoom = getWaldurRoom(room.roomId);
    if (!eventId || !waldurRoom) return;
    // isBotUser goes by the default localpart, which operators can change.
    if (event.getSender() === waldurRoom.bot_user_id) return;
    if (event.isRedacted() || room.hasUserReadEvent(userId, eventId)) return;
    // The level may have changed while the event waited for its key or
    // the delay.
    const level = getRoomNotificationLevel(client, room.roomId);
    if (!levelAllows(level, kind === 'mention' || kind === 'room')) return;
    // A call that ended within the delay has nothing left to join.
    if (kind === 'call' && !isCallGoing(room, Date.now())) return;
    sink.notice({
      roomId: room.roomId,
      event,
      kind,
      waldurRoom,
      senderName: senderName(event, waldurRoom),
    });
  };

  const scheduleAsk = (
    event: MatrixEvent,
    room: Room,
    level: RoomNotificationLevel,
  ) => {
    const kind: AskOrMessage | null =
      getAskKind(client, event, userId) ??
      (level !== 'all'
        ? null
        : isNewMessage(event, userId)
          ? 'message'
          : isCallStart(event, room, userId)
            ? 'call'
            : null);
    if (!kind) return;
    const timer = setTimeout(() => {
      timers.delete(timer);
      checkAsk(event, room, kind);
    }, ASK_DELAY_MS);
    timers.add(timer);
  };

  // Without waitMs, until the key arrives or the connection ends.
  const awaitDecryption = (
    event: MatrixEvent,
    waitMs: number | undefined,
    onReady: () => void,
  ) => {
    const stopWaiting = () => {
      clearTimeout(expiry);
      timers.delete(expiry);
      awaitingDecryption.delete(event);
      event.removeListener('Event.decrypted' as any, onDecrypted);
    };
    const onDecrypted = () => {
      if (isUndecrypted(event)) return;
      stopWaiting();
      onReady();
    };
    const expiry =
      waitMs === undefined ? undefined : setTimeout(stopWaiting, waitMs);
    if (expiry) timers.add(expiry);
    awaitingDecryption.set(event, onDecrypted);
    event.on('Event.decrypted' as any, onDecrypted);
  };

  // The welcome skips the age cap and the initial sync rule: it tells a
  // member about a chat however long ago the chat started.
  const considerWelcome = (event: MatrixEvent, room: Room) => {
    const eventId = event.getId();
    if (!eventId || welcomed.has(eventId)) return;
    if (welcomeBatch.has(event) || awaitingDecryption.has(event)) return;
    if (isUndecrypted(event)) {
      // A key restored from backup after the login can take a while.
      awaitDecryption(event, undefined, () => considerWelcome(event, room));
      return;
    }
    const botUserId = getWaldurRoom(room.roomId)?.bot_user_id;
    if (!isWelcome(event, botUserId, userId)) return;
    welcomeBatch.set(event, room);
    if (!welcomeTimer) {
      welcomeTimer = setTimeout(flushWelcomes, ASK_DELAY_MS);
      timers.add(welcomeTimer);
    }
  };

  // After the login, and for a room listed only after its events arrived.
  const scanWelcomes = (roomIds: Iterable<string>) => {
    if (!client.isInitialSyncComplete()) return;
    for (const roomId of roomIds) {
      const room = client.getRoom(roomId);
      if (!room) continue;
      const botUserId = getWaldurRoom(roomId)?.bot_user_id;
      room
        .getLiveTimeline()
        .getEvents()
        .filter((event) => event.getSender() === botUserId)
        .forEach((event) => considerWelcome(event, room));
    }
  };

  const onTimeline = (
    event: MatrixEvent,
    room: Room | undefined,
    toStartOfTimeline: boolean | undefined,
    removed: boolean,
    data: IRoomTimelineData,
  ) => {
    // The initial sync, and the catch-up after a sync error, replay history
    // as live events.
    if (!client.isInitialSyncComplete()) return;
    if (!room || toStartOfTimeline || removed || !data?.liveEvent) return;
    const level = getRoomNotificationLevel(client, room.roomId);
    if (level === 'mute') return;
    const botUserId = getWaldurRoom(room.roomId)?.bot_user_id;
    if (event.getSender() === botUserId) {
      considerWelcome(event, room);
      return;
    }
    // Server-relative, so a client clock that is off does not matter.
    if (event.getLocalAge() > ASK_MAX_EVENT_AGE_MS) return;
    // Rooms are encrypted: the mention is only visible once decrypted.
    if (isUndecrypted(event)) {
      // A key that arrives later than this is for an ask too old to toast.
      awaitDecryption(event, ASK_MAX_EVENT_AGE_MS - event.getLocalAge(), () =>
        // The room may have been listed while the key was on its way.
        event.getSender() === getWaldurRoom(room.roomId)?.bot_user_id
          ? considerWelcome(event, room)
          : scheduleAsk(event, room, level),
      );
    } else {
      scheduleAsk(event, room, level);
    }
  };

  const onReceipt = (_event: MatrixEvent, room: Room) =>
    sink.read(room.roomId, room);

  const onRedaction = (redaction: MatrixEvent, room: Room) => {
    const redactedEventId = redaction.getAssociatedId();
    if (redactedEventId) sink.redacted(room.roomId, redactedEventId);
  };

  const onVisibilityChange = () => {
    if (document.visibilityState !== 'visible') return;
    sink.visible();
  };

  // Push rules arrive as global account data.
  const onAccountData = () => sink.levelsChanged();

  client.on('Room.timeline' as any, onTimeline);
  client.on('Room.receipt' as any, onReceipt);
  client.on('Room.redaction' as any, onRedaction);
  client.on('accountData' as any, onAccountData);
  document.addEventListener('visibilitychange', onVisibilityChange);
  // The tab may have turned visible while disconnected, with no listener.
  onVisibilityChange();

  const stop = () => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    client.removeListener('Room.timeline' as any, onTimeline);
    client.removeListener('Room.receipt' as any, onReceipt);
    client.removeListener('Room.redaction' as any, onRedaction);
    client.removeListener('accountData' as any, onAccountData);
    timers.forEach(clearTimeout);
    awaitingDecryption.forEach((onDecrypted, event) =>
      event.removeListener('Event.decrypted' as any, onDecrypted),
    );
  };
  return Object.assign(stop, { scanWelcomes });
}
