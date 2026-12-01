import { UIBlock } from '@/ai-assistant/lib/types';

/**
 * Confirmation tokens of the VM order previews streamed in this session.
 *
 * The server sends a preview's token only in the live stream frame and leaves
 * it out of the stored message, so a thread refetched after the stream would
 * lose it. The stored block keeps the preview's identity, though: its
 * `preview_id`, or for an older backend its `confirmation_expires_at`. That is
 * what this keys on, so a refetched preview finds its token again. Kept in
 * memory only and cleared when the session ends, so a page reload or another
 * user signing in drops every token, and old previews read as expired, which
 * is what the server would answer for them anyway.
 */
type PreviewIdentity = Pick<
  UIBlock,
  'confirmation_token' | 'confirmation_expires_at' | 'preview_id'
>;

// null: two previews claimed the key, so it identifies neither.
const tokens = new Map<string, string | null>();
// Tokens sent with Create whose order is in flight or was placed.
const sent = new Set<string>();

const keyOf = ({
  preview_id,
  confirmation_expires_at,
}: PreviewIdentity): string | undefined => {
  if (preview_id) return `preview:${preview_id}`;
  if (confirmation_expires_at) return `expires:${confirmation_expires_at}`;
  return undefined;
};

export const rememberConfirmationToken = (preview: PreviewIdentity) => {
  const token = preview.confirmation_token;
  const key = keyOf(preview);
  if (!token || !key) return;
  const known = tokens.get(key);
  // Two previews with one expiry (one reply can preview several VMs) cannot
  // be told apart by it: recover neither rather than confirm the wrong one.
  // Their live blocks still carry their own tokens.
  tokens.set(key, known === undefined || known === token ? token : null);
};

export const confirmationTokenFor = (
  block: PreviewIdentity,
): string | undefined => {
  if (block.confirmation_token) return block.confirmation_token;
  const key = keyOf(block);
  return key ? (tokens.get(key) ?? undefined) : undefined;
};

export const markConfirmationSent = (token: string) => {
  sent.add(token);
};

/** The confirmation placed no order: the token stays usable until it expires. */
export const clearConfirmationSent = (token: string) => {
  sent.delete(token);
};

export const isConfirmationSent = (token: string) => sent.has(token);

export const clearConfirmationTokens = () => {
  tokens.clear();
  sent.clear();
};
