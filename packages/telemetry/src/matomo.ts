import MatomoTracker from '@jonkoops/matomo-tracker';

export let MatomoInstance: MatomoTracker | null = null;

export interface MatomoInitOptions {
  isAllowed: boolean;
  urlBase?: string;
  siteId?: number;
}

/**
 * Matomo's visit cookies and the positive consent cookie.
 * `mtm_consent_removed` stays: forgetConsentGiven sets it, and Matomo
 * will not send hits while it is present. setConsentGiven, pushed
 * whenever tracking is allowed, is what deletes it.
 */
const TRACKING_COOKIE = /^_pk_|^mtm_consent$/;

/**
 * Remove analytics cookies Matomo may have set on an earlier visit.
 * Withdrawal has to work even when the tracker script is not loaded on
 * this page, which is the case when consent was refused before boot.
 */
export function deleteMatomoCookies() {
  if (typeof document === 'undefined') return;
  const names = document.cookie
    .split(';')
    .map((part) => part.split('=')[0]?.trim() ?? '')
    .filter((name) => TRACKING_COOKIE.test(name));
  for (const name of names) {
    document.cookie = `${name}=; Max-Age=0; path=/`;
    if (typeof location !== 'undefined' && location.hostname) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=${location.hostname}`;
    }
  }
}

export function initMatomoTracker(options: MatomoInitOptions) {
  if (!(options.isAllowed && options.urlBase && options.siteId)) return;
  // A refresh of the signed-in user asks to start tracking again while
  // the tracker from boot is still running. Building another one only
  // hits the library's "queue already exists" return.
  if (MatomoInstance) return;
  MatomoInstance = new MatomoTracker({
    urlBase: options.urlBase,
    siteId: options.siteId,
  });
  // Always, including the first start. forgetConsentGiven calls
  // requireConsent and leaves mtm_consent_removed, and Matomo then queues
  // every hit without sending it. setConsentGiven clears that cookie and
  // resumes tracking; when consent was never required it changes nothing.
  //
  // This cannot be decided from _paq.length. Once matomo.js has loaded it
  // replaces the array with a { push } object, which has no length, so a
  // "queue is non-empty" check is false in the only case that needs it.
  MatomoInstance.pushInstruction('setConsentGiven');
}

/** Stop tracking and delete Matomo's cookies. Safe when tracking never started. */
export function stopMatomoTracker() {
  if (MatomoInstance) {
    MatomoInstance.pushInstruction('forgetConsentGiven');
    MatomoInstance.pushInstruction('deleteCookies');
    MatomoInstance = null;
  }
  deleteMatomoCookies();
}
