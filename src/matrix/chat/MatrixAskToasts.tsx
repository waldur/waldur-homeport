import type { MatrixEvent } from 'matrix-js-sdk';
import { FunctionComponent, useEffect, useMemo, useRef } from 'react';
import type { MatrixRoom } from 'waldur-js-client';

import { dismiss, show, toastStore } from 'waldur-notifications';

import { ENV } from '@/core/config';
import { useDrawer } from '@/drawer/actions';
import { translate } from '@/i18n';
import { openSupportDrawer } from '@/support/openSupportDrawer';

import {
  ASK_TOAST_DURATION_MS,
  AskKind,
  askToastId,
  isCallGoing,
  WELCOME_SUMMARY_TOAST_ID,
  WELCOME_TOAST_LIMIT,
} from './askEvents';
import {
  AskNotice,
  AskPipeline,
  AskSink,
  levelAllows,
  startAskPipeline,
} from './askPipeline';
import { getCallAvailability } from './call/callAvailability';
import {
  isLocalScreenSharing,
  useLocalScreenSharing,
} from './call/localScreenShare';
import { useMatrixCall } from './call/useMatrixCall';
import {
  getShowMessageText,
  markHiddenAsk,
} from './desktopNotificationPreferences';
import {
  appUrl,
  closeDesktopNotifications,
  notifyDesktop,
  roomTag,
} from './desktopNotifications';
import { messagePreview } from './messagePreview';
import { getRoomNotificationLevel } from './notificationLevel';
import { isDiscussionRoom } from './roomKind';
import {
  isChatEmailPaused,
  useChatEmailSettings,
} from './useChatEmailSettings';
import { useMatrixClient } from './useMatrixClient';
import { useMemberMatrixRooms } from './useMemberMatrixRooms';

interface RoomAsks {
  count: number;
  // Plain messages, toasted in a room set to All.
  messages: number;
  lastEventId: string;
  // The event the title is about, previewed with it: a plain message after an
  // ask keeps the ask's, as it keeps the ask's wording. A welcome and a call
  // start have none.
  titleEvent?: MatrixEvent;
  // A plain message after an ask keeps the ask's wording.
  askTitle?: string;
  // Set while the tab is hidden. Radix pauses a toast's timer on window blur
  // only while a toast is already open, so one shown now would time out unseen.
  parkedTitle?: string;
  // The bot's welcome, until a mention or message replaces it. It shows at
  // Mentions only, as an ask does, without counting as one.
  welcome?: boolean;
  // The title is a call start, until something else replaces it: stale once
  // the call is over.
  call?: boolean;
}

// Closed on its timeout, X, swipe or action; a timer paused by hover or window
// blur keeps it open.
const isToastOpen = (id: string) =>
  toastStore.getSnapshot().some((toast) => toast.id === id && toast.open);

const askTitle = (kind: AskKind, name: string, count: number) => {
  if (count > 1) return translate('{count} mentions', { count });
  return kind === 'room'
    ? translate('{name} notified everyone', { name })
    : translate('{name} mentioned you', { name });
};

const callTitle = (name: string) =>
  translate('{name} started a call', { name });

const messageTitle = (name: string, count: number) =>
  count > 1
    ? translate('{count} new messages', { count })
    : translate('New message from {name}', { name });

// Hidden at once when sharing starts, not only from the next toast: one paused
// by the window blur of the screen picker would stay on the shared screen.
const AskPreview: FunctionComponent<{ text: string }> = ({ text }) =>
  useLocalScreenSharing() ? null : (
    <span className="line-clamp-1 wrap-anywhere">{text}</span>
  );

const welcomeTitle = (count = 1, discussion = false) =>
  count > 1
    ? translate('You were added to {count} team chats', { count })
    : discussion
      ? translate('You were added to a discussion')
      : translate('You were added to a team chat');

// Posted by every hidden tab; the worker shows it only while no Waldur tab is
// visible, and the shared tag folds the copies into one. A welcome is the
// bot's, and the bot's events never alert.
const notifyHidden = (
  { roomId, kind, waldurRoom }: AskNotice,
  title: string,
  titleEvent: MatrixEvent,
) => {
  // Read when posted: either can change while the ask waits. A call
  // membership has no text.
  const text =
    kind !== 'call' && getShowMessageText() && !isLocalScreenSharing()
      ? messagePreview(titleEvent)
      : '';
  void notifyDesktop({
    tag: roomTag(roomId),
    title,
    // Never the project: it shows on a lock screen, as the push does.
    body: text || ENV.plugins.WALDUR_CORE.SITE_NAME,
    silent: kind === 'room',
    // A discussion's scope is a workflow step, which has no communication tab.
    url:
      waldurRoom.scope_uuid && !isDiscussionRoom(waldurRoom.scope_type)
        ? appUrl(`projects/${waldurRoom.scope_uuid}/communication/`)
        : appUrl(),
    roomUuid: waldurRoom.uuid,
    // The event it shows, which is the one a push for this room would repeat.
    eventId: titleEvent.getId(),
  });
  // Missed while away: the moment to offer desktop notifications.
  if (kind === 'mention' || kind === 'room') markHiddenAsk();
};

/**
 * Toasts what the ask pipeline lets through: a mention, a reply or an admin's
 * `@room` in a Waldur room that is still unread a moment later, wherever the
 * user is in the app, and every other message in a room set to All. Renders
 * nothing: the toast goes through the app's notification store.
 */
export const MatrixAskToasts: FunctionComponent = () => {
  const { client, connectionState, userId } = useMatrixClient();
  const { data: rooms } = useMemberMatrixRooms();
  const { data: emailSettings } = useChatEmailSettings();
  const { openDrawer } = useDrawer();
  const asksRef = useRef(new Map<string, RoomAsks>());
  // Welcome event ids handled this session, so a reconnect does not toast one
  // again.
  const welcomedRef = useRef(new Set<string>());
  // The rooms the collapsed welcome toast counts.
  const summaryRoomsRef = useRef(new Set<string>());
  const pipelineRef = useRef<AskPipeline | null>(null);
  // Read when a toast shows and again on its click: the call can change while
  // the toast is up.
  const call = useMatrixCall();
  const callRef = useRef(call);
  callRef.current = call;
  const connected = connectionState === 'connected';

  const waldurRooms = useMemo(
    () =>
      new Map<string, MatrixRoom>(
        (rooms ?? []).filter((r) => r.room_id).map((r) => [r.room_id, r]),
      ),
    [rooms],
  );
  // Read through a ref, so a refetched room list neither re-subscribes nor
  // drops the asks waiting out their delay.
  const waldurRoomsRef = useRef(waldurRooms);
  waldurRoomsRef.current = waldurRooms;
  // The settings, not a flag: a pause ends by itself, with no refetch, so it
  // is checked against the clock when each ask arrives.
  const emailSettingsRef = useRef(emailSettings);
  emailSettingsRef.current = emailSettings;
  const pauseUntil = emailSettings?.pause_until;

  // A pause holds OS notifications as well as toasts, including those already
  // posted. Keyed on the end time, not a paused flag: nothing re-renders when
  // a pause runs out, so the flag would still be true when the next starts.
  useEffect(() => {
    if (isChatEmailPaused(emailSettingsRef.current)) {
      void closeDesktopNotifications();
    }
  }, [pauseUntil]);

  // Counts belong to one Matrix user: after a logout or impersonation they
  // would land in someone else's toast. Kept apart from the subscription
  // below, which a sync error re-runs without changing the user.
  useEffect(() => {
    const asks = asksRef.current;
    const welcomed = welcomedRef.current;
    return () => {
      asks.forEach((_ask, roomId) => {
        dismiss(askToastId(roomId));
        void closeDesktopNotifications(roomTag(roomId));
      });
      asks.clear();
      welcomed.clear();
      dismiss(WELCOME_SUMMARY_TOAST_ID);
    };
  }, [userId]);

  useEffect(() => {
    if (!client || !connected || !userId) return;
    const asks = asksRef.current;
    const summaryRooms = summaryRoomsRef.current;
    // The welcomes of one batch that show now, once the batch is complete.
    let shownWelcomes: string[] = [];

    // Not while in a call, which joining would drop, nor once the room's call
    // is over, as that would start a new one.
    const canJoinCall = (roomId: string, roomUuid: string) => {
      const { rtcAvailable, callState, callRoomUuid } = callRef.current;
      const room = client.getRoom(roomId);
      return (
        !!room &&
        isCallGoing(room, Date.now()) &&
        getCallAvailability({
          rtcAvailable,
          callState,
          callRoomUuid,
          roomUuid,
          // Every Waldur room is.
          roomEncrypted: true,
        }).canStart
      );
    };

    const showToast = (roomId: string, title: string, event?: MatrixEvent) => {
      const waldurRoom = waldurRoomsRef.current.get(roomId);
      if (!waldurRoom) return;
      const projectName = waldurRoom.scope_name ?? waldurRoom.room_name;
      // Decided when shown: a toast parked before sharing started shows none.
      const preview =
        event && !isLocalScreenSharing() ? messagePreview(event) : '';
      const message = preview ? (
        <>
          {projectName}
          <AskPreview text={preview} />
        </>
      ) : (
        projectName
      );
      const openChat = () =>
        openSupportDrawer(openDrawer, {
          defaultRoomUuid: waldurRoom.uuid,
          discussion: isDiscussionRoom(waldurRoom.scope_type),
        });
      const joinable = canJoinCall(roomId, waldurRoom.uuid);
      show('info', title, message, {
        id: askToastId(roomId),
        duration: ASK_TOAST_DURATION_MS,
        actions: [
          ...(joinable
            ? [
                {
                  label: translate('Join call'),
                  primary: true,
                  onClick: () => {
                    openChat();
                    if (canJoinCall(roomId, waldurRoom.uuid)) {
                      void callRef.current.startCall({
                        roomId,
                        roomUuid: waldurRoom.uuid,
                      });
                    }
                  },
                },
              ]
            : []),
          {
            label: translate('Open chat'),
            primary: !joinable,
            onClick: openChat,
          },
        ],
      });
    };

    const showWelcomeSummary = () => {
      show('info', welcomeTitle(summaryRooms.size), undefined, {
        id: WELCOME_SUMMARY_TOAST_ID,
        duration: ASK_TOAST_DURATION_MS,
        actions: [
          {
            label: translate('Open chat'),
            primary: true,
            onClick: () => openSupportDrawer(openDrawer, { roomList: true }),
          },
        ],
      });
    };

    const showWelcomes = (roomIds: string[]) => {
      if (!roomIds.length) return;
      if (!isToastOpen(WELCOME_SUMMARY_TOAST_ID)) summaryRooms.clear();
      const onScreen = [...asks]
        .filter(
          ([roomId, ask]) => ask.welcome && isToastOpen(askToastId(roomId)),
        )
        .map(([roomId]) => roomId);
      if (
        !summaryRooms.size &&
        onScreen.length + roomIds.length <= WELCOME_TOAST_LIMIT
      ) {
        roomIds.forEach((roomId) =>
          showToast(
            roomId,
            welcomeTitle(
              1,
              isDiscussionRoom(waldurRoomsRef.current.get(roomId)?.scope_type),
            ),
          ),
        );
        return;
      }
      // Once collapsed, it stays one toast until it closes.
      onScreen.forEach((roomId) => dismiss(askToastId(roomId)));
      [...onScreen, ...roomIds].forEach((roomId) => summaryRooms.add(roomId));
      showWelcomeSummary();
    };

    const addWelcome = (roomId: string, eventId: string) => {
      // A room with a toast of its own needs no welcome.
      if (asks.has(roomId)) return;
      const visible = document.visibilityState === 'visible';
      asks.set(roomId, {
        count: 0,
        messages: 0,
        lastEventId: eventId,
        welcome: true,
        parkedTitle: visible
          ? undefined
          : welcomeTitle(
              1,
              isDiscussionRoom(waldurRoomsRef.current.get(roomId)?.scope_type),
            ),
      });
      if (visible) shownWelcomes.push(roomId);
    };

    // Closes its OS notification on every path, even one that leaves the toast
    // to time out: with the ask gone, no later receipt or redaction would.
    const dropAsk = (roomId: string) => {
      asks.delete(roomId);
      void closeDesktopNotifications(roomTag(roomId));
    };

    const clearAsk = (roomId: string) => {
      dropAsk(roomId);
      dismiss(askToastId(roomId));
      // Only while it is open: an update would bring back a closed toast.
      if (
        summaryRooms.delete(roomId) &&
        isToastOpen(WELCOME_SUMMARY_TOAST_ID)
      ) {
        if (summaryRooms.size) showWelcomeSummary();
        else dismiss(WELCOME_SUMMARY_TOAST_ID);
      }
    };

    const sink: AskSink = {
      notice: (notice) => {
        // Dropped, not held: the unread counts still show it.
        if (isChatEmailPaused(emailSettingsRef.current)) return;
        const { roomId, event, kind, senderName } = notice;
        if (kind === 'welcome') {
          addWelcome(roomId, event.getId());
          return;
        }
        const prev = asks.get(roomId);
        const ask: RoomAsks = {
          count: prev?.count ?? 0,
          messages: prev?.messages ?? 0,
          lastEventId: event.getId(),
          askTitle: prev?.askTitle,
          call: kind === 'call',
        };
        let title: string;
        if (kind === 'call') {
          // Shown over a pending mention: the call is what can't wait. Not
          // kept as the room's title, so the next message goes back to it.
          title = callTitle(senderName);
        } else if (kind === 'message') {
          ask.messages += 1;
          title = ask.askTitle ?? messageTitle(senderName, ask.messages);
        } else {
          ask.count += 1;
          title = ask.askTitle = askTitle(kind, senderName, ask.count);
        }
        const titleEvent =
          (kind === 'message' && ask.askTitle && prev?.titleEvent) || event;
        // A membership has no text to preview.
        const previewEvent = kind === 'call' ? undefined : titleEvent;
        ask.titleEvent = previewEvent;
        if (document.visibilityState === 'visible') {
          asks.set(roomId, ask);
          showToast(roomId, title, previewEvent);
        } else {
          asks.set(roomId, { ...ask, parkedTitle: title });
          notifyHidden(notice, title, titleEvent);
        }
      },

      welcomesDone: () => {
        const roomIds = shownWelcomes;
        shownWelcomes = [];
        showWelcomes(roomIds);
      },

      read: (roomId, room) => {
        const ask = asks.get(roomId);
        if (!ask) return;
        // A gappy sync resets the live timeline, after which the ask's read
        // state can no longer be told.
        if (!room.findEventById(ask.lastEventId)) {
          dropAsk(roomId);
        } else if (room.hasUserReadEvent(userId, ask.lastEventId)) {
          clearAsk(roomId);
        }
      },

      // Also the event the title is about: its text is what the toast and the
      // OS notification preview.
      redacted: (roomId, redactedEventId) => {
        const ask = asks.get(roomId);
        if (
          ask &&
          (ask.lastEventId === redactedEventId ||
            ask.titleEvent?.getId() === redactedEventId)
        ) {
          clearAsk(roomId);
        }
      },

      visible: () => {
        const welcomes: string[] = [];
        const pausedNow = isChatEmailPaused(emailSettingsRef.current);
        asks.forEach((ask, roomId) => {
          const title = ask.parkedTitle;
          if (!title) return;
          const room = client.getRoom(roomId);
          if (
            !pausedNow &&
            room?.findEventById(ask.lastEventId) &&
            !room.hasUserReadEvent(userId, ask.lastEventId) &&
            (!ask.call || isCallGoing(room, Date.now())) &&
            levelAllows(
              getRoomNotificationLevel(client, roomId),
              ask.count > 0 || Boolean(ask.welcome),
            )
          ) {
            ask.parkedTitle = undefined;
            if (ask.welcome) welcomes.push(roomId);
            else showToast(roomId, title, ask.titleEvent);
          } else {
            dropAsk(roomId);
          }
        });
        showWelcomes(welcomes);
      },

      // Muting a room closes its toast.
      levelsChanged: () => {
        asks.forEach((_ask, roomId) => {
          if (getRoomNotificationLevel(client, roomId) === 'mute') {
            clearAsk(roomId);
          }
        });
      },
    };

    const pipeline = startAskPipeline(
      client,
      userId,
      (roomId) => waldurRoomsRef.current.get(roomId),
      sink,
      welcomedRef.current,
    );
    pipelineRef.current = pipeline;
    return () => {
      pipelineRef.current = null;
      pipeline();
    };
  }, [client, connected, userId, openDrawer]);

  // The rooms are listed only after the sync, and a room joined since only
  // after its events arrived.
  useEffect(() => {
    pipelineRef.current?.scanWelcomes(waldurRooms.keys());
  }, [waldurRooms, client, connected, userId]);

  return null;
};
