import type { MatrixClient, MatrixEvent } from 'matrix-js-sdk';

import {
  CALL_MEMBER_EVENT,
  makeCallMemberStateKey,
} from './call/callMembership';

/**
 * A room key that reaches this session by rehydrating the dehydrated device,
 * sent by a device that has since been signed out (a Waldur logout, or the
 * prune of idle web devices), cannot be tied to a cross-signed device. The
 * SDK refuses it under OnlySignedDevicesIsolationMode and never retries, and
 * this session keeps that copy even when the backup offers another. The
 * session does back the key up, and a new device reads it from the backup,
 * which carries no sender device to check. So once the backup holds the key,
 * a new session reads the message.
 *
 * The same codes also refuse a device that exists but was never cross-signed.
 * That refusal is the trust policy working, so only senders whose device is
 * gone count. The device is the one the event names, which the sender sets and
 * nothing checks: a sender can name a device that doesn't exist. That reads no
 * more than a reload would, as every new session takes such a key from the
 * backup, but it can restart the session, so restarts are spaced out (see
 * MatrixChatProvider).
 */

const UNTRUSTED_SENDER_CODES = new Set([
  'UNSIGNED_SENDER_DEVICE',
  'UNKNOWN_SENDER_DEVICE',
]);

type BackedUpSession = { roomId: string; sessionId: string };

export type SessionRef = BackedUpSession & { sender: string; deviceId: string };

const isUntrustedSenderFailure = (event: MatrixEvent) =>
  UNTRUSTED_SENDER_CODES.has(event.decryptionFailureReason as string);

export const untrustedSenderSessions = (client: MatrixClient): SessionRef[] => {
  const sessions = new Map<string, SessionRef>();
  for (const room of client.getRooms()) {
    for (const event of room.getLiveTimeline().getEvents()) {
      if (!isUntrustedSenderFailure(event)) continue;
      const { session_id: sessionId, device_id: deviceId } =
        event.getWireContent() ?? {};
      const sender = event.getSender();
      if (sessionId && deviceId && sender && !sessions.has(sessionId)) {
        sessions.set(sessionId, {
          roomId: event.getRoomId()!,
          sessionId,
          sender,
          deviceId,
        });
      }
    }
  }
  return [...sessions.values()];
};

/**
 * Asks the homeserver rather than the crypto machine, whose list can be empty
 * because it has not been fetched yet. A sender left out of the answer stays
 * refused: not knowing a device is no reason to work around the refusal.
 */
const withDeviceGone = async (client: MatrixClient, sessions: SessionRef[]) => {
  if (!sessions.length) return [];
  const { device_keys: devices } = await client.downloadKeysForUsers([
    ...new Set(sessions.map(({ sender }) => sender)),
  ]);
  return sessions.filter(
    ({ sender, deviceId }) => devices[sender] && !devices[sender][deviceId],
  );
};

/**
 * Whether a restart now would cut something off: a message still being sent,
 * or a call, which runs on this client.
 */
export const chatSessionBusy = (client: MatrixClient): boolean => {
  // An attachment or voice message is sent only once its upload is done.
  if (client.getCurrentUploads().length) return true;
  const userId = client.getUserId() ?? '';
  const deviceId = client.getDeviceId() ?? '';
  return client.getRooms().some((room) => {
    // A failed message stays pending for good; only its status tells.
    if (room.getPendingEvents().some(({ status }) => status !== 'not_sent')) {
      return true;
    }
    const membership = room.currentState.getStateEvents(
      CALL_MEMBER_EVENT,
      makeCallMemberStateKey(userId, deviceId, room.getVersion()),
    );
    // Leaving a call leaves the state event behind with empty content.
    return Boolean(
      membership && Object.keys(membership.getContent() ?? {}).length,
    );
  });
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isInBackup = (
  client: MatrixClient,
  version: string,
  { roomId, sessionId }: BackedUpSession,
) =>
  client.http
    .authedRequest(
      'GET' as any,
      `/room_keys/keys/${encodeURIComponent(roomId)}/${encodeURIComponent(sessionId)}`,
      { version },
      undefined,
      // Strings rather than the SDK's enums keep matrix-js-sdk out of the
      // main bundle.
      { prefix: '/_matrix/client/v3' as any },
    )
    .then(
      () => true,
      () => false,
    );

/**
 * Whether the backup comes to hold every session in time. This session
 * uploads them a few seconds after it got them; restarting before then
 * would lose the only copy.
 */
export const waitUntilBackedUp = async (
  client: MatrixClient,
  sessions: BackedUpSession[],
  {
    isCurrent,
    intervalMs = 2000,
    timeoutMs = 30_000,
  }: { isCurrent: () => boolean; intervalMs?: number; timeoutMs?: number },
): Promise<boolean> => {
  const version = await client.getCrypto()?.getActiveSessionBackupVersion();
  if (!version) return false;
  const deadline = Date.now() + timeoutMs;
  let missing = sessions;
  while (isCurrent()) {
    const present = await Promise.all(
      missing.map((session) => isInBackup(client, version, session)),
    );
    missing = missing.filter((_, i) => !present[i]);
    if (!missing.length) return true;
    if (Date.now() + intervalMs > deadline) return false;
    await sleep(intervalMs);
  }
  return false;
};

const RECHECK_DELAY_MS = 1000;
const IDLE_POLL_MS = 2000;

/**
 * Call `onRecover` once the backup holds the key of a message refused for its
 * sender device. Each session is tried once per page, through `tried`, so a
 * message the new session can't read either doesn't restart it again. The
 * message has been unreadable for seconds already, so the restart waits for
 * the chat to be idle rather than cut off a send or a call.
 */
export const watchUntrustedSenders = (
  client: MatrixClient,
  {
    tried,
    isCurrent,
    isBusy,
    onRecover,
  }: {
    tried: Set<string>;
    isCurrent: () => boolean;
    isBusy: () => boolean;
    onRecover: () => void;
  },
): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | null = null;

  let checking = false;

  const newRefusals = async () => {
    // A stopped client's crypto fails with "null pointer passed to rust".
    if (!isCurrent()) return [];
    const refused = await withDeviceGone(
      client,
      untrustedSenderSessions(client).filter(
        ({ sessionId }) => !tried.has(sessionId),
      ),
    );
    return isCurrent() ? refused : [];
  };

  const check = async () => {
    if (checking) return;
    checking = true;
    try {
      let refused = await newRefusals();
      if (!refused.length) return;
      // A message refused during the wait is waited for as well: this session
      // may hold the only copy of its key until the backup has it.
      do {
        refused.forEach(({ sessionId }) => tried.add(sessionId));
        if (!(await waitUntilBackedUp(client, refused, { isCurrent }))) return;
        while (isCurrent() && isBusy()) await sleep(IDLE_POLL_MS);
        refused = await newRefusals();
      } while (refused.length || (isCurrent() && isBusy()));
      if (isCurrent()) onRecover();
    } finally {
      checking = false;
    }
  };

  // Crypto calls reject once the client is stopped; the message then stays
  // as it was, which is all a failed recovery can leave.
  const run = () => check().catch(() => undefined);

  // Keys a rehydration brings are retried after setup has returned, so a
  // refusal can surface later.
  const onDecrypted = (event: MatrixEvent) => {
    if (!isUntrustedSenderFailure(event)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void run();
    }, RECHECK_DELAY_MS);
  };

  client.on('Event.decrypted' as any, onDecrypted);
  void run();

  return () => {
    if (timer) clearTimeout(timer);
    client.removeListener('Event.decrypted' as any, onDecrypted);
  };
};
