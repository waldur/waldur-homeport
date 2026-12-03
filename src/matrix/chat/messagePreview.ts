import type { MatrixEvent } from 'matrix-js-sdk';

import { translate } from '@/i18n';

import {
  getDisplayedContent,
  getReplyToEventId,
  stripReplyFallback,
} from './messageRelations';
import { isMediaMsgtype } from './previewClassifier';

/** Longest preview, in code points, the "…" included. */
export const PREVIEW_MAX_LENGTH = 100;

const TEXT_MSGTYPES = new Set(['m.text', 'm.notice', 'm.emote']);

/**
 * One line of a chat message for a toast: its text, or "sent a file" for an
 * attachment, so a file name never reads as something the sender said.
 * Empty when the message has nothing to preview.
 */
export function messagePreview(event: MatrixEvent): string {
  // Through getDisplayedContent like the timeline and the room list, so an
  // edit made before the toast shows is previewed, and only a valid one.
  const { content } = getDisplayedContent(event);
  if (isMediaMsgtype(content.msgtype)) return translate('sent a file');
  if (!TEXT_MSGTYPES.has(content.msgtype)) return '';
  // Event content is whatever the sender wrote, not necessarily a string.
  if (typeof content.body !== 'string') return '';

  const body = getReplyToEventId(event)
    ? stripReplyFallback(content.body)
    : content.body;
  const line = body.replace(/\s+/g, ' ').trim();
  // Code points, not UTF-16 units, so the cut never leaves half an emoji.
  const chars = Array.from(line);
  if (chars.length <= PREVIEW_MAX_LENGTH) return line;
  return `${chars
    .slice(0, PREVIEW_MAX_LENGTH - 1)
    .join('')
    .trimEnd()}…`;
}
