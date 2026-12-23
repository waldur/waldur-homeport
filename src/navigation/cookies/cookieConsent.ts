import {
  CookieConsent,
  User,
  usersMeCookieConsentUpdate,
} from 'waldur-js-client';

import { applyAnalyticsConsent, matomoConfigured } from '@/core/matomo';
import { ImpersonationStorage } from '@/core/StorageManager';

import {
  clearVisitChoice,
  getConsent,
  getVisitChoice,
  markVisitChoice,
} from './CookiesStorage';

/** The parts of the signed-in user this module reads. */
export type ConsentAccount = Pick<User, 'uuid' | 'cookie_consent'>;

/**
 * `undefined` when the account payload has no `cookie_consent` (an older
 * API, or a profile that is not allowed to show it). `null` when the
 * field is present and the person has not decided.
 */
function readCookieConsent(
  user: ConsentAccount | null | undefined,
): CookieConsent | null | undefined {
  if (!user || !Object.prototype.hasOwnProperty.call(user, 'cookie_consent')) {
    return undefined;
  }
  return user.cookie_consent ?? null;
}

/** `true`/`false` once decided, `null` when asked and undecided, `undefined` when the API has no field. */
export function accountAnalytics(
  user: ConsentAccount | null | undefined,
): boolean | null | undefined {
  const consent = readCookieConsent(user);
  if (consent === undefined) return undefined;
  return consent?.analytics ?? null;
}

/**
 * A choice made in this tab. `true` counts only when Matomo is configured:
 * without it, a stored "accept all" is the essential-cookies notice being
 * dismissed, not a yes to analytics. A refusal counts either way.
 */
function visitAnalytics(): boolean | null {
  const visit = getVisitChoice();
  if (visit === 'essential') return false;
  if (visit === 'true' && matomoConfigured()) return true;
  return null;
}

/**
 * This visit's click wins. Otherwise the account. A leftover in
 * localStorage with no visit mark is not copied onto the account.
 */
export function initialAnalyticsEnabled(
  user: ConsentAccount | null | undefined,
): boolean {
  const visit = visitAnalytics();
  if (visit !== null) return visit;
  const account = accountAnalytics(user);
  if (account === true || account === false) return account;
  return getConsent() === 'true' && matomoConfigured();
}

export function canRecordOnAccount(
  user: ConsentAccount | null | undefined,
  impersonating = Boolean(ImpersonationStorage.get()),
): boolean {
  // Staff impersonating, and any session the API would refuse, must not
  // write a decision. The route answers 403 unless it is the person's own
  // sign-in. A missing field means this API cannot store one yet.
  return (
    Boolean(user) && !impersonating && readCookieConsent(user) !== undefined
  );
}

export async function putCookieConsent(
  analytics: boolean,
): Promise<CookieConsent> {
  const { data } = await usersMeCookieConsentUpdate({ body: { analytics } });
  return data;
}

// One upload per account and choice. Repeating it is a no-op on the
// server, and a refresh of /users/me/ would otherwise send it again.
const uploaded = new Set<string>();

export function resetCookieConsentUploads() {
  uploaded.clear();
}

/**
 * Sign-out, including a session another tab ended. This tab's click belongs
 * to the person who left. Login does not come through here: a choice made
 * before signing in is still written to that account.
 */
export function forgetAnalyticsVisit() {
  clearVisitChoice();
  resetCookieConsentUploads();
}

function uploadVisitChoice(user: ConsentAccount, analytics: boolean) {
  if (!canRecordOnAccount(user) || !user.uuid) return;
  const account = accountAnalytics(user);
  if (account === analytics) {
    clearVisitChoice();
    return;
  }
  const key = `${user.uuid}:${analytics}`;
  if (uploaded.has(key)) return;
  uploaded.add(key);
  // The mark stays until a later refresh reports this same choice. Clearing
  // it on success would let a refresh that left earlier put the old account
  // value back.
  void putCookieConsent(analytics).catch(() => {
    uploaded.delete(key);
  });
}

/**
 * A choice made in this tab is written to the account. Otherwise the
 * account is applied. A leftover in localStorage, with no visit mark, is
 * left on this browser and is not copied onto the account.
 *
 * Applying the choice is synchronous, so Matomo matches it before the next
 * page view. The upload is not: sign-in must not wait on it.
 */
export function reconcileCookieConsent(
  user: ConsentAccount | null | undefined,
) {
  if (!user || ImpersonationStorage.get()) return;
  const visit = visitAnalytics();
  if (visit !== null) {
    applyAnalyticsConsent(visit);
    uploadVisitChoice(user, visit);
    return;
  }
  const account = accountAnalytics(user);
  if (account === true || account === false) {
    applyAnalyticsConsent(account);
  }
}

/**
 * The banner's path: the browser takes the choice immediately, then the
 * account is told. The visit mark stays until a refresh reports the same
 * choice, so a response that left earlier cannot put the old value back.
 * A failed upload leaves the mark; the next sign-in tries again.
 */
export function rememberAnalyticsChoice(
  analytics: boolean,
  user: ConsentAccount | null | undefined,
  onSaved?: (saved: CookieConsent) => void,
) {
  applyAnalyticsConsent(analytics);
  markVisitChoice(analytics ? 'true' : 'essential');
  if (!canRecordOnAccount(user) || !user?.uuid) return;
  if (accountAnalytics(user) === analytics) {
    clearVisitChoice();
    return;
  }
  const key = `${user.uuid}:${analytics}`;
  if (uploaded.has(key)) return;
  uploaded.add(key);
  void putCookieConsent(analytics)
    .then((saved) => onSaved?.(saved))
    .catch(() => {
      uploaded.delete(key);
    });
}
