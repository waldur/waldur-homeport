// Grants the API lets the user use more than once. A grant to reveal an API
// key keeps working for the same action for a while after its first use (the
// challenge's `reuse_seconds`), so a reload of the inference playground, or a
// second key, need not ask "Confirm it's you" again. Kept per action, in
// memory and in sessionStorage, so they last a reload but not the tab. Only
// the grant is kept, never what it revealed.
//
// A grant is kept for the session that obtained it: each is stored with a
// fingerprint of that session's Authorization header, so a tab signed in as
// someone else finds nothing. Signing out forgets them all (clearAuthTokens):
// every sign-in of one user returns the same token, so the fingerprint alone
// could not tell the next sign-in from this one.

interface KeptGrant {
  grant: string;
  /** When the server stops taking it, in ms since the epoch. */
  until: number;
  /** Fingerprint of the Authorization header it was obtained under. */
  owner: string;
}

const STORAGE_KEY = 'waldur/reauthentication-grants';

let kept: Record<string, KeptGrant> | undefined;

// Counts sign-outs on this page. A request still out when the user signs out
// must not keep its grant, nor use one, in the session after: the next
// sign-in as the same user returns the same token, so only this tells them
// apart.
let session = 0;

/** This page's current session, to compare with one captured earlier. */
export const getGrantSession = () => session;

const getStorage = (): Storage | undefined => {
  try {
    return globalThis.sessionStorage ?? undefined;
  } catch {
    // Storage disabled by the browser: memory alone, for this page.
    return undefined;
  }
};

const load = (): Record<string, KeptGrant> => {
  if (kept) return kept;
  kept = {};
  try {
    const stored = JSON.parse(getStorage()?.getItem(STORAGE_KEY) ?? '{}');
    if (stored && typeof stored === 'object') kept = stored;
  } catch {
    // Unreadable: start empty.
  }
  return kept;
};

const save = () => {
  try {
    const storage = getStorage();
    if (!storage) return;
    if (kept && Object.keys(kept).length) {
      storage.setItem(STORAGE_KEY, JSON.stringify(kept));
    } else {
      storage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Full or disabled: the memory copy still serves this page.
  }
};

// FNV-1a: enough to tell one session's header from another's, and says
// nothing usable about the token it was computed from.
const fingerprint = (authHeader: string | undefined) => {
  let hash = 0x811c9dc5;
  for (const char of authHeader ?? '') {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16);
};

/** Keep `grant` for `action` until `until` (ms), for this session. */
export const keepGrant = (
  action: string,
  grant: string,
  until: number,
  authHeader: string | undefined,
) => {
  load()[action] = { grant, until, owner: fingerprint(authHeader) };
  save();
};

/**
 * The grant kept for `action` in this session, or null. One that has run
 * out, or belongs to another session, is dropped.
 */
export const getKeptGrant = (
  action: string,
  authHeader: string | undefined,
  now = Date.now(),
): string | null => {
  const entry = load()[action];
  if (!entry) return null;
  if (entry.until <= now || entry.owner !== fingerprint(authHeader)) {
    forgetGrant(action);
    return null;
  }
  return entry.grant;
};

/**
 * Forgets the grant kept for `action`; only if it is still `grant`, when one
 * is named, so a newer grant another request just kept stays.
 */
export const forgetGrant = (action: string, grant?: string) => {
  const entry = load()[action];
  if (entry && (grant === undefined || entry.grant === grant)) {
    delete kept![action];
    save();
  }
};

/** Drops every kept grant: the session they were for has ended. */
export const forgetAllGrants = () => {
  session += 1;
  kept = {};
  save();
};
