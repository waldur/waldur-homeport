import type { MatrixEvent, Room } from 'matrix-js-sdk';

import { ENV } from '@/core/config';
import { stripHtml } from '@/core/sanitize';
import { translate } from '@/i18n';
import { getDateLocale } from '@/i18n/LanguageUtilsService';

import { parseEncryptedFile } from './attachmentCrypto';
import {
  CALL_STARTED_MESSAGE_TYPE,
  CallTransition,
  isCallTransitionType,
} from './call/callTimeline';
import {
  getReplacedEventId,
  getReplyToEventId,
  getDisplayedContent,
  REDACTED_MESSAGE_TYPE,
  stripReplyFallback,
} from './messageRelations';
import { ASSISTANT_BLOCKS_KEY } from './ticketDraft/constants';
import { MatrixChatMessage, ReactionAggregate } from './types';

/** Message type of the row standing in for an event that can't be decrypted. */
export const UNDECRYPTABLE_MESSAGE_TYPE = 'waldur.undecryptable';

// Types Waldur gives its own stand-in rows; a sender can't claim them.
const INTERNAL_MESSAGE_TYPES = new Set([
  UNDECRYPTABLE_MESSAGE_TYPE,
  REDACTED_MESSAGE_TYPE,
]);

const isInternalMessageType = (type: string) =>
  INTERNAL_MESSAGE_TYPES.has(type) || isCallTransitionType(type);

const memberDisplayName = (userId: string, room?: Room) =>
  room?.getMember(userId)?.name || formatDisplayName(userId);

/**
 * The row marking where the room's call started or ended, at the call member
 * event that did it (see `findCallTransitions`).
 */
export function mapCallTransitionToMessage(
  event: MatrixEvent,
  { type, participants }: CallTransition,
  room?: Room,
): MatrixChatMessage {
  const senderId = event.getSender();
  return {
    eventId: event.getId(),
    sender: senderId,
    senderDisplayName: memberDisplayName(senderId, room),
    body: '',
    timestamp: event.getTs(),
    type,
    callParticipants:
      type === CALL_STARTED_MESSAGE_TYPE
        ? participants.map((userId) => ({
            userId,
            displayName: memberDisplayName(userId, room),
          }))
        : undefined,
  };
}

/**
 * Map a timeline event to a message row, or null when it has none.
 *
 * `editsIndex` holds the loaded edit events by the id of the message they
 * edit (see `indexEdits`); without it the room's events are searched, which
 * is fine for one event but not for a whole timeline.
 */
export function mapEventToMessage(
  event: MatrixEvent,
  room?: Room,
  editsIndex?: Map<string, MatrixEvent[]>,
): MatrixChatMessage | null {
  // An edit changes the message it replaces and has no row of its own, even
  // when it can't be decrypted.
  if (getReplacedEventId(event)) return null;
  const type = event.getType();
  if (event.isRedacted?.()) {
    // Other redacted events (reactions, state) have no row to keep.
    if (type !== 'm.room.message' && type !== 'm.room.encrypted') return null;
    const senderId = event.getSender();
    return {
      eventId: event.getId(),
      sender: senderId,
      senderDisplayName:
        room?.getMember(senderId)?.name || formatDisplayName(senderId),
      body: '',
      timestamp: event.getTs(),
      type: REDACTED_MESSAGE_TYPE,
      redacted: true,
    };
  }
  // Checked before the type: once decryption fails, matrix-js-sdk reports the
  // event as an m.room.message (msgtype m.bad.encrypted) whose body is its own
  // untranslated error text. Such an event keeps a row with a notice, so it
  // doesn't silently vanish from the conversation.
  if (event.isDecryptionFailure?.()) {
    const senderId = event.getSender();
    return {
      eventId: event.getId(),
      sender: senderId,
      senderDisplayName:
        room?.getMember(senderId)?.name || formatDisplayName(senderId),
      body: translate('Unable to decrypt this message.'),
      timestamp: event.getTs(),
      type: UNDECRYPTABLE_MESSAGE_TYPE,
    };
  }
  // Still being decrypted: it shows up once matrix-js-sdk emits
  // Event.decrypted.
  if (type !== 'm.room.message') return null;

  const { content, edit } = getDisplayedContent(event, room, editsIndex);
  const replyToEventId = getReplyToEventId(event);
  const isMediaMsg =
    content.msgtype === 'm.image' ||
    content.msgtype === 'm.video' ||
    content.msgtype === 'm.audio' ||
    content.msgtype === 'm.file';
  // Drop only bodyless *text* events. Media/voice notes carry their payload in
  // url/info/MSC fields and are valid with an empty body (some clients omit it).
  // Event content is whatever the sender wrote, not necessarily strings.
  let body = typeof content.body === 'string' ? content.body : '';
  if (replyToEventId) body = stripReplyFallback(body);
  if (!body && !isMediaMsg) return null;

  const senderId = event.getSender();
  const member = room?.getMember(senderId);

  const mentionsField = content['m.mentions'];
  const mentionedUserIds = Array.isArray(mentionsField?.user_ids)
    ? (mentionsField.user_ids as unknown[]).filter(
        (v): v is string => typeof v === 'string',
      )
    : undefined;

  // As receivers' push rules judge it: anyone can write the field, but only
  // a sender with the power level notifies the room.
  const mentionsRoom =
    (mentionsField?.room === true &&
      room?.currentState?.mayTriggerNotifOfType?.('room', senderId)) ||
    undefined;

  // MSC3245 marks a clip as a voice note; MSC1767 carries the precomputed
  // waveform + duration so the player draws bars without re-decoding the blob.
  const audioExt = content['org.matrix.msc1767.audio'];
  const isVoice = content['org.matrix.msc3245.voice'] !== undefined;
  const waveform = Array.isArray(audioExt?.waveform)
    ? (audioExt.waveform as unknown[]).filter(
        (v): v is number => typeof v === 'number',
      )
    : undefined;
  const durationMs =
    typeof audioExt?.duration === 'number'
      ? audioExt.duration
      : typeof content.info?.duration === 'number'
        ? content.info.duration
        : undefined;

  // Encrypted media carries `file` instead of `url`. A malformed one is kept
  // as such, so it shows an error rather than falling back to a clear `url`.
  const file =
    isMediaMsg && content.file !== undefined
      ? parseEncryptedFile(content.file)
      : undefined;

  return {
    eventId: event.getId(),
    txnId: event.getTxnId?.() ?? undefined,
    sender: senderId,
    senderDisplayName: member?.name || formatDisplayName(senderId),
    body,
    timestamp: event.getTs(),
    // The stand-in types are Waldur's own; a sender who claims one gets a
    // plain text message, not the notice style.
    type:
      typeof content.msgtype === 'string' &&
      !isInternalMessageType(content.msgtype)
        ? content.msgtype
        : 'm.text',
    url: typeof content.url === 'string' ? content.url : undefined,
    file: file ?? undefined,
    fileInvalid: file === null || undefined,
    info: content.info,
    mentionedUserIds,
    mentionsRoom,
    isVoice,
    waveform,
    durationMs,
    // A local echo is not encrypted until it is sent; only a delivered event
    // can be judged.
    unencrypted:
      (Boolean(room?.hasEncryptionStateEvent?.()) &&
        !event.status &&
        // An edit in clear of an encrypted message is never applied (see
        // isValidEdit), so only the original is judged.
        !event.isEncrypted()) ||
      undefined,
    replyToEventId,
    edited: edit ? true : undefined,
    assistantBlocks: content[ASSISTANT_BLOCKS_KEY],
  };
}

/** Whether a message carries an attachment, encrypted or not. */
export const hasMedia = (
  message: Pick<MatrixChatMessage, 'url' | 'file' | 'fileInvalid'>,
) => Boolean(message.url || message.file || message.fileInvalid);

/**
 * Resolve a Matrix user ID to their canonical Waldur full name.
 * Matrix display names are user-controlled and unreliable (emoji, etc.), so we
 * prefer the full name from the Waldur member list and only fall back — for
 * users with no Waldur account, e.g. native Matrix users — to the sanitized
 * Matrix name, and finally to the humanized localpart.
 */
export function resolveMemberName(
  userId: string,
  memberNames: Map<string, string>,
  matrixName?: string | null,
): string {
  const waldurName = memberNames.get(userId);
  if (waldurName) return waldurName;
  // matrix-js-sdk's `RoomMember.name` returns the raw user ID when no display
  // name is set — treat that as "no name" so we humanize the localpart instead.
  const hasRealName = matrixName && matrixName !== userId;
  const sanitized = hasRealName ? sanitizeName(matrixName) : '';
  return sanitized || formatDisplayName(userId);
}

/** Resolve a message sender to their canonical Waldur full name. */
export function getSenderName(
  message: MatrixChatMessage,
  memberNames: Map<string, string>,
): string {
  return resolveMemberName(
    message.sender,
    memberNames,
    message.senderDisplayName,
  );
}

/** The Waldur appservice bot's Matrix localpart ends in `-bot`. */
export function isBotUser(userId: string): boolean {
  const match = userId.match(/^@([^:]+):/);
  return Boolean(match && match[1].endsWith('-bot'));
}

export function formatDisplayName(userId: string): string {
  const match = userId.match(/^@([^:]+):/);
  if (!match) return userId;
  const localpart = match[1];

  // The appservice bot has no Waldur User row and often no homeserver-stored
  // display name, so without this special case the generic humanization path
  // below would surface "Waldur Bot" verbatim — wrong on whitelabel deployments
  // even when SITE_NAME has been customized.
  if (localpart.endsWith('-bot')) {
    const siteName = ENV.plugins.WALDUR_CORE?.SITE_NAME || 'Waldur';
    return `${siteName} Bot`;
  }

  return localpart
    .replace(/[._-]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Strip emoji and pictographic characters from a user-controlled Matrix
 * display name. Without this, `Avatar` derives initials with `charAt(0)`,
 * which splits an emoji's surrogate pair and renders a broken glyph.
 */
export function sanitizeName(name: string): string {
  return name
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Flatten a Matrix `formatted_body` (HTML) into a single line of plain text for
 * conversation-list previews. The security-sensitive tag stripping is delegated
 * to the shared DOMPurify-based {@link stripHtml} sanitizer (so future hardening
 * applies here too, and `<script>`/`<style>` *content* is dropped rather than
 * surfaced as preview text). `stripHtml` returns an HTML string with entities
 * still encoded, so `textContent` on the now tag-free result decodes them
 * (`&lt;` → `<`); whitespace is then collapsed to a single clamped line.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  const sanitized = stripHtml(html);
  const decoded =
    new DOMParser().parseFromString(sanitized, 'text/html').body.textContent ??
    '';
  return decoded.replace(/\s+/g, ' ').trim();
}

export function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString(getDateLocale(), {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Compact timestamp for conversation rows: time today, weekday this week, else date. */
export function formatRelativeTime(timestamp: number): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const locale = getDateLocale();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  const diffDays = (now.getTime() - date.getTime()) / 86_400_000;
  if (diffDays < 7) {
    return date.toLocaleDateString(locale, { weekday: 'short' });
  }
  return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export function formatDateSeparator(timestamp: number): string {
  const date = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return translate('Today');
  if (date.toDateString() === yesterday.toDateString())
    return translate('Yesterday');

  return date.toLocaleDateString(getDateLocale(), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Group `m.reaction` events by their target message and emoji key.
 * Returns both per-message aggregates and the per-key reactor user_id lists
 * (needed for tooltips). Non-reaction events and redacted reactions are
 * skipped silently.
 */
export function aggregateReactions(
  events: MatrixEvent[],
  myUserId: string,
): {
  aggregates: Map<string, ReactionAggregate[]>;
  reactors: Map<string, Record<string, string[]>>;
} {
  const aggBuckets = new Map<
    string,
    Map<string, { count: number; reactedByMe: boolean; myEventId?: string }>
  >();
  const senderBuckets = new Map<string, Map<string, string[]>>();

  for (const event of events) {
    if (event.getType() !== 'm.reaction') continue;
    if (event.isRedacted?.()) continue;

    const relatesTo = event.getContent()?.['m.relates_to'];
    if (!relatesTo) continue;
    const targetId: string | undefined = relatesTo.event_id;
    const key: string | undefined = relatesTo.key;
    if (!targetId || !key) continue;
    const sender = event.getSender();
    if (!sender) continue;

    // Pending (local-echo) events still count toward UI display so the
    // user sees feedback immediately. But their event IDs are transient
    // (matrix-js-sdk prefixes with `~`) and using them as `myEventId`
    // would make `client.redactEvent` choke — so we only capture the
    // event ID once it's been ack'd by the homeserver.
    const eventId = event.getId();
    const isPending = (event as any).status != null || eventId?.startsWith('~');

    let byKey = aggBuckets.get(targetId);
    if (!byKey) {
      byKey = new Map();
      aggBuckets.set(targetId, byKey);
    }
    let agg = byKey.get(key);
    if (!agg) {
      agg = { count: 0, reactedByMe: false, myEventId: undefined };
      byKey.set(key, agg);
    }
    agg.count += 1;
    if (sender === myUserId) {
      agg.reactedByMe = true;
      if (!isPending) agg.myEventId = eventId;
    }

    let sByKey = senderBuckets.get(targetId);
    if (!sByKey) {
      sByKey = new Map();
      senderBuckets.set(targetId, sByKey);
    }
    const list = sByKey.get(key) ?? [];
    list.push(sender);
    sByKey.set(key, list);
  }

  const aggregates = new Map<string, ReactionAggregate[]>();
  for (const [targetId, byKey] of aggBuckets) {
    const list: ReactionAggregate[] = [];
    for (const [key, { count, reactedByMe, myEventId }] of byKey) {
      list.push({ key, count, reactedByMe, myEventId });
    }
    aggregates.set(targetId, list);
  }

  const reactors = new Map<string, Record<string, string[]>>();
  for (const [targetId, sByKey] of senderBuckets) {
    const obj: Record<string, string[]> = {};
    for (const [key, ids] of sByKey) obj[key] = ids;
    reactors.set(targetId, obj);
  }

  return { aggregates, reactors };
}

/**
 * Like {@link aggregateReactions} but scoped to one message — for live event
 * handlers (timeline insert, local-echo swap, reaction-redaction) that touch
 * exactly one message. Walking the whole timeline per emoji on a long room is
 * O(n) per reaction; scoping the result to a single target lets `setMessages`
 * splice in just that row instead of re-mapping the entire list.
 */
export function aggregateReactionsForTarget(
  events: MatrixEvent[],
  targetId: string,
  myUserId: string,
): { reactions: ReactionAggregate[]; reactors: Record<string, string[]> } {
  const byKey = new Map<
    string,
    { count: number; reactedByMe: boolean; myEventId?: string }
  >();
  const senders: Record<string, string[]> = {};

  for (const event of events) {
    if (event.getType() !== 'm.reaction') continue;
    if (event.isRedacted?.()) continue;

    const relatesTo = event.getContent()?.['m.relates_to'];
    if (!relatesTo || relatesTo.event_id !== targetId) continue;
    const key: string | undefined = relatesTo.key;
    if (!key) continue;
    const sender = event.getSender();
    if (!sender) continue;

    const eventId = event.getId();
    const isPending = (event as any).status != null || eventId?.startsWith('~');

    let agg = byKey.get(key);
    if (!agg) {
      agg = { count: 0, reactedByMe: false, myEventId: undefined };
      byKey.set(key, agg);
    }
    agg.count += 1;
    if (sender === myUserId) {
      agg.reactedByMe = true;
      if (!isPending) agg.myEventId = eventId;
    }

    const list = senders[key] ?? [];
    list.push(sender);
    senders[key] = list;
  }

  const reactions: ReactionAggregate[] = [];
  for (const [key, { count, reactedByMe, myEventId }] of byKey) {
    reactions.push({ key, count, reactedByMe, myEventId });
  }
  return { reactions, reactors: senders };
}
