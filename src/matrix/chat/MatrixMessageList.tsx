import {
  FC,
  Fragment,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';

import { isCallTransitionType } from './call/callTimeline';
import { CallTimelineRow } from './call/CallTimelineRow';
import { MatrixMessageItem } from './MatrixMessageItem';
import {
  parseTicketDraftOutcome,
  TicketDraftOutcome,
} from './ticketDraft/parseTicketDraft';
import { useRefreshCommandsOnTicketNotice } from './ticketDraft/useRefreshCommandsOnTicketNotice';
import { MatrixChatMessage } from './types';
import { useRoomBotUserId } from './useRoomBotUserId';
import { formatDateSeparator, getSenderName } from './utils';

interface MatrixMessageListProps {
  messages: MatrixChatMessage[];
  userId: string | null;
  memberNames: Map<string, string>;
  memberImages?: Map<string, string>;
  loading: boolean;
  loadingOlder: boolean;
  hasOlderMessages: boolean;
  onLoadOlder: () => void;
  onReadLatest?: (eventId: string) => void;
}

function shouldShowDateSeparator(
  messages: MatrixChatMessage[],
  index: number,
): boolean {
  if (index === 0) return true;
  const current = new Date(messages[index].timestamp).toDateString();
  const previous = new Date(messages[index - 1].timestamp).toDateString();
  return current !== previous;
}

const CONTINUATION_WINDOW_MS = 5 * 60 * 1000;

function isScrolledToBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 50;
}

// Stable empty fallback so the optional image map doesn't churn the memo.
const EMPTY_MEMBER_IMAGES: Map<string, string> = new Map();

function isContinuation(messages: MatrixChatMessage[], index: number): boolean {
  if (index === 0 || shouldShowDateSeparator(messages, index)) return false;
  const current = messages[index];
  const previous = messages[index - 1];
  return (
    !isCallTransitionType(previous.type) &&
    current.sender === previous.sender &&
    current.timestamp - previous.timestamp < CONTINUATION_WINDOW_MS
  );
}

// Memoized: the composer's draft context (text + pending files) lives above
// this list in MatrixChatDrawer, so every keystroke re-renders the drawer.
// Without memo that cascade re-renders every message row on each keypress.
const MatrixMessageListInner: FC<MatrixMessageListProps> = ({
  messages,
  userId,
  memberNames,
  memberImages = EMPTY_MEMBER_IMAGES,
  loading,
  loadingOlder,
  hasOlderMessages,
  onLoadOlder,
  onReadLatest,
}) => {
  // Replies quote their parent from the loaded messages.
  const messagesById = useMemo(
    () => new Map(messages.map((m) => [m.eventId, m])),
    [messages],
  );

  // Typed blocks are trusted only from the room's own bot.
  const roomBotUserId = useRoomBotUserId();
  useRefreshCommandsOnTicketNotice(messages, roomBotUserId, loading);

  // Ticket draft cards show what became of them from the bot's follow-ups.
  const ticketDraftOutcomes = useMemo(
    () =>
      new Map(
        messages
          .map((m) =>
            parseTicketDraftOutcome(
              m.sender,
              m.type,
              m.assistantBlocks,
              roomBotUserId,
            ),
          )
          .filter((entry): entry is [string, TicketDraftOutcome] =>
            Boolean(entry),
          ),
      ),
    [messages, roomBotUserId],
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const wasAtBottomRef = useRef(true);
  // The list's height at its last resize, 0 while it is hidden.
  const heightRef = useRef(0);
  // The message we keep stationary while content above the viewport changes
  // height — history prepend AND the images inside those older messages, which
  // decode asynchronously well after the prepend. Stored as the topmost visible
  // message plus its offset from the viewport top; a one-shot scrollHeight delta
  // can't cover the late image growth, which is what catapults the reader off
  // the pictures they were looking at.
  const anchorRef = useRef<{ eventId: string; top: number } | null>(null);
  const anchorRafRef = useRef<number | null>(null);
  const didInitialScrollRef = useRef(false);

  // Track if user is at the bottom before new messages arrive
  const checkIfAtBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    // Mid-resize the browser moves the list itself: not the user leaving the
    // bottom. The resize observer, which runs next, goes by where they were.
    if (heightRef.current && heightRef.current !== el.clientHeight) return;
    wasAtBottomRef.current = isScrolledToBottom(el);
  }, []);

  // Record the topmost visible message and its offset from the viewport top, so
  // a later height change above it can be undone. Skipped at the bottom — the
  // bottom-pin path owns that case.
  const captureAnchor = useCallback(() => {
    const el = containerRef.current;
    if (!el || wasAtBottomRef.current) {
      anchorRef.current = null;
      return;
    }
    const viewportTop = el.getBoundingClientRect().top;
    const nodes = el.querySelectorAll<HTMLElement>('[data-event-id]');
    for (let i = 0; i < nodes.length; i++) {
      const offset = nodes[i].getBoundingClientRect().top - viewportTop;
      if (offset >= 0) {
        anchorRef.current = { eventId: nodes[i].dataset.eventId!, top: offset };
        return;
      }
    }
    anchorRef.current = null;
  }, []);

  // Re-pin the anchored message to the offset it had when captured, absorbing
  // whatever height a prepend or a freshly decoded image added above it.
  const restoreAnchor = useCallback(() => {
    const el = containerRef.current;
    const anchor = anchorRef.current;
    if (!el || !anchor || wasAtBottomRef.current) return;
    const node = el.querySelector<HTMLElement>(
      `[data-event-id="${CSS.escape(anchor.eventId)}"]`,
    );
    if (!node) return;
    const offset =
      node.getBoundingClientRect().top - el.getBoundingClientRect().top;
    const delta = offset - anchor.top;
    if (Math.abs(delta) >= 1) el.scrollTop += delta;
  }, []);

  // Off screen until the observer says otherwise: SupportDrawer keeps the Team
  // chat tab mounted under Helpdesk, so the list can load while hidden.
  const onScreenRef = useRef(typeof IntersectionObserver === 'undefined');

  // Report the newest message as read whenever it sits at the bottom of the
  // viewport — on open, after auto-scrolling to a new message, or once the
  // user scrolls back down. This is what clears the room's unread badge.
  // Only while the chat is actually on screen: a hidden browser tab, or the
  // chat tab hidden under another drawer tab, would otherwise mark messages
  // read that nobody has seen.
  const reportLatestRead = useCallback(() => {
    if (loading || messages.length === 0) return;
    if (document.visibilityState !== 'visible' || !onScreenRef.current) return;
    onReadLatest?.(messages[messages.length - 1].eventId);
  }, [loading, messages, onReadLatest]);
  const reportLatestReadRef = useRef(reportLatestRead);
  reportLatestReadRef.current = reportLatestRead;

  // Catch up once the list is back on screen (a display:none ancestor, like
  // the inactive Team chat tab, never intersects). Measure rather than trust
  // wasAtBottomRef: a display:none list can't auto-scroll, so messages that
  // arrived meanwhile sit below the viewport while the ref still says bottom,
  // and it stays stale until the user scrolls. Keyed on `loading`: the stream
  // container only mounts once it flips false.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      // Queued entries are in time order: a hide and a show can arrive together.
      const entry = entries[entries.length - 1];
      const cameOnScreen = entry.isIntersecting && !onScreenRef.current;
      onScreenRef.current = entry.isIntersecting;
      if (cameOnScreen && isScrolledToBottom(el)) reportLatestReadRef.current();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      onScreenRef.current = false;
    };
  }, [loading]);

  // Catch up on what arrived while the browser tab was hidden, once the user
  // can see it. Measured for the same reason as above: wasAtBottomRef can
  // still be stale from an earlier stint in a hidden drawer tab.
  useEffect(() => {
    const onVisibilityChange = () => {
      const el = containerRef.current;
      if (
        document.visibilityState === 'visible' &&
        el &&
        isScrolledToBottom(el)
      )
        reportLatestRead();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [reportLatestRead]);

  // Keep the viewport pinned to the bottom for: initial load, tail updates
  // while the user is parked at the bottom, and the rapid fill-too-short
  // backfill cycles that pad out a too-short stream. The history-prepend
  // and reaction-while-scrolled-up cases skip the scroll — the anchor-restore
  // effect below handles those.
  //
  // useLayoutEffect, not useEffect: the scroll must run before the browser
  // paints the freshly-mounted stream. With a post-paint effect the first
  // frame shows the timeline at scrollTop 0, then snaps to the bottom — a
  // visible flash of the oldest messages on every room open.
  useLayoutEffect(() => {
    if (loading) {
      didInitialScrollRef.current = false;
      return;
    }
    if (messages.length === 0) return;
    if (didInitialScrollRef.current && !wasAtBottomRef.current) return;
    didInitialScrollRef.current = true;
    bottomRef.current?.scrollIntoView();
    reportLatestRead();
  }, [loading, messages, reportLatestRead]);

  const handleScroll = useCallback(() => {
    checkIfAtBottom();
    if (wasAtBottomRef.current) reportLatestRead();
    // Keep the anchor tracking the topmost visible message as the user scrolls,
    // throttled to a frame: scroll fires far more often than content reflows.
    if (anchorRafRef.current == null) {
      anchorRafRef.current = requestAnimationFrame(() => {
        anchorRafRef.current = null;
        captureAnchor();
      });
    }
    const el = containerRef.current;
    if (!el) return;
    // Only treat low scrollTop as "user scrolled to top" when content
    // actually overflows. When scrollHeight <= clientHeight, scrollTop is
    // pinned to 0 by layout — that's not a user signal, and anchoring at
    // that point would strand the viewport mid-history after the backfill.
    // fillIfTooShort handles the short-content case instead.
    if (
      el.scrollHeight > el.clientHeight &&
      el.scrollTop < 120 &&
      hasOlderMessages &&
      !loadingOlder
    ) {
      // Capture now, synchronously, before the prepend — the throttled rAF
      // capture could otherwise land after older messages mount and re-anchor
      // to the wrong (new) top.
      if (anchorRafRef.current != null) {
        cancelAnimationFrame(anchorRafRef.current);
        anchorRafRef.current = null;
      }
      captureAnchor();
      onLoadOlder();
    }
  }, [
    captureAnchor,
    checkIfAtBottom,
    hasOlderMessages,
    loadingOlder,
    onLoadOlder,
    reportLatestRead,
  ]);

  // Media (images, video, stickers) resolve asynchronously and grow the
  // stream height after the one-shot initial scroll has already run. When
  // that growth lands while the viewport is parked at the bottom, re-pin so
  // a just-opened room with a trailing image still settles on the newest
  // message instead of stranding a half-screen above it. `load` doesn't
  // bubble, so the listener catches it in the capture phase.
  //
  // Depend on `loading`: the stream container only mounts once loading flips
  // false, so attaching on mount alone (a [] effect) would read a null ref
  // and never bind — exactly the case where media-driven growth happens.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onMediaLoad = () => {
      // Parked at the bottom: keep the newest message in view. Scrolled up into
      // history: hold the reader's place as the image grows above them, instead
      // of letting that growth shove the timeline down.
      if (wasAtBottomRef.current) bottomRef.current?.scrollIntoView();
      else restoreAnchor();
    };
    el.addEventListener('load', onMediaLoad, true);
    return () => el.removeEventListener('load', onMediaLoad, true);
  }, [loading, restoreAnchor]);

  // A call above the chat changes the list's height as people come and go.
  // Parked at the bottom, stay there. Not for a list that was hidden: it may
  // hold new messages below what the user last saw.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    heightRef.current = el.clientHeight;
    const observer = new ResizeObserver(() => {
      const wasHidden = heightRef.current === 0;
      heightRef.current = el.clientHeight;
      if (!wasHidden && el.clientHeight > 0 && wasAtBottomRef.current)
        el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading]);

  // After older messages prepend, re-pin the anchored message so the viewport
  // stays put instead of jumping. The media-load listener above keeps it pinned
  // as the prepended images decode afterwards.
  useLayoutEffect(() => {
    restoreAnchor();
  }, [messages, restoreAnchor]);

  useEffect(
    () => () => {
      if (anchorRafRef.current != null)
        cancelAnimationFrame(anchorRafRef.current);
    },
    [],
  );

  // Keep the stream tall enough to scroll: while it doesn't overflow, pull
  // older messages until it does (or history runs out). The ResizeObserver
  // re-checks when the panel becomes visible or is resized.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const fillIfTooShort = () => {
      if (
        el.clientHeight > 0 &&
        el.scrollHeight <= el.clientHeight &&
        hasOlderMessages &&
        !loadingOlder &&
        !loading
      ) {
        onLoadOlder();
      }
    };
    fillIfTooShort();
    const observer = new ResizeObserver(fillIfTooShort);
    observer.observe(el);
    return () => observer.disconnect();
  }, [messages, hasOlderMessages, loadingOlder, loading, onLoadOlder]);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full">
        <LoadingSpinner />
      </div>
    );
  }

  // The stream container must mount even when `messages` is empty so the
  // fill-if-too-short effect above can trigger a scrollback. Without it, a
  // room whose initial sync only brought state events (no displayable
  // messages) stays stuck on the empty state until the user sends a message
  // and reopens the room.
  const showEmptyState = messages.length === 0 && !loadingOlder;

  return (
    <div
      ref={containerRef}
      className="tc-stream h-full"
      onScroll={handleScroll}
    >
      {loadingOlder && (
        <div className="text-center">
          <LoadingSpinner />
        </div>
      )}
      {showEmptyState ? (
        <div className="flex justify-center items-center grow text-quaternary">
          {translate('No messages yet. Start the conversation!')}
        </div>
      ) : (
        <>
          {messages.map((msg, i) => (
            <Fragment key={msg.eventId}>
              {shouldShowDateSeparator(messages, i) && (
                <div className="tc-day">
                  <span>{formatDateSeparator(msg.timestamp)}</span>
                </div>
              )}
              {isCallTransitionType(msg.type) ? (
                <CallTimelineRow
                  message={msg}
                  senderName={getSenderName(msg, memberNames)}
                  memberNames={memberNames}
                  currentUserId={userId}
                />
              ) : (
                <MatrixMessageItem
                  message={msg}
                  isOwn={msg.sender === userId}
                  senderName={getSenderName(msg, memberNames)}
                  senderImage={memberImages.get(msg.sender)}
                  continuation={isContinuation(messages, i)}
                  memberNames={memberNames}
                  currentUserId={userId}
                  ticketDraftOutcomes={ticketDraftOutcomes}
                  roomBotUserId={roomBotUserId}
                  replyParent={
                    msg.replyToEventId
                      ? messagesById.get(msg.replyToEventId)
                      : undefined
                  }
                />
              )}
            </Fragment>
          ))}
          <div ref={bottomRef} />
        </>
      )}
    </div>
  );
};

export const MatrixMessageList = memo(MatrixMessageListInner);
