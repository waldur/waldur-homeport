import { User } from 'waldur-js-client';

import { forgetUserSessionData } from 'waldur-auth-core';

import { initApiClient } from '@/core/api';
import { ENV } from '@/core/config';
import { createTabChannel } from '@/core/tabChannel';
import { forgetDrawerSession } from '@/drawer/drawerSession';
import { forgetAnalyticsVisit } from '@/navigation/cookies/cookieConsent';
import { router } from '@/router';
import store from '@/store/store';
import { rememberBlockedNavigation } from '@/user/blockedNavigation';
import { needsPasskeyEnrollment } from '@/user/passkeys/enforcement';
import { clearImpersonationData, isUserValid } from '@/user/UsersService';
import { getUser } from '@/workspace/selectors';

import {
  AuthTokenExpiryStorage,
  AuthTokenStorage,
  RedirectStorage,
} from '../core/StorageManager';

import { clearAuthTokens } from './AuthService';
import { DEFAULT_REDIRECT_STATE, getLandingState } from './landingState';
import { resetSessionState } from './sessionReset';
import { getOauthURL } from './utils';

/**
 * Homeport-specific adapter over ./AuthService: everything here talks to
 * @uirouter/react and the global Redux store, so it stays in homeport rather
 * than the portable auth core. A future standalone auth app implements its
 * own thin equivalent instead of importing this file.
 */

// Pages a fresh login is routed through before it resumes the intended one
const PASSKEY_GATE_STATE = 'profile-passkeys-required';
const PROFILE_GATE_STATE = 'profile-manage';

/**
 * Whether `stateName` is a step of signing in rather than a page the user
 * chose: the login form, the SSO callbacks under `home.`, and the gates
 * resolvePostLoginTarget sends a fresh login through.
 */
export const isSignInStep = (stateName: string) =>
  stateName === 'login' ||
  stateName.startsWith('home.') ||
  stateName === PASSKEY_GATE_STATE ||
  stateName === PROFILE_GATE_STATE;

/**
 * A plain copy of the pending toParams that JSON.stringify can always take.
 * router.globals.params is a StateParams that ui-router rewrites in place on
 * every transition, so a caller that passed it to go('login') as toParams
 * leaves it pointing at itself; its own values are the login page's by then,
 * so nothing of the intended page is left to keep.
 */
const toPlainParams = (toParams: object | undefined): object => {
  if (!toParams || toParams === router.globals.params) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(toParams).filter(([, value]) => value !== toParams),
  );
};

export function storeRedirect() {
  if (
    router.globals.params?.toState &&
    router.globals.params?.toState !== DEFAULT_REDIRECT_STATE &&
    !router.globals.params?.toState.startsWith('error')
  ) {
    RedirectStorage.set({
      toState: router.globals.params.toState,
      toParams: toPlainParams(router.globals.params.toParams),
    });
    forgetReturnUrl();
  }
}

/**
 * Sign in again through an OIDC provider and come back to the current page.
 * For a signed-in user whose identity provider token is no longer usable
 * (e.g. HPC services after the provider's session ended): the login callback
 * resumes the page from RedirectStorage, as it does after any login.
 */
export function signInAgainHere(provider: string) {
  const current = router.globals.current;
  if (current?.name && !isSignInStep(current.name)) {
    RedirectStorage.set({
      toState: current.name,
      toParams: toPlainParams({ ...router.globals.params }),
    });
    forgetReturnUrl();
  }
  window.location.assign(getOauthURL({ provider }));
}

// Where an app outside the portal's router asked to return after sign-in
// (a micro-app sends `/login/?next=<its page>`). Kept for the tab, so it
// survives a round trip through an identity provider. public/boot-redirect.js
// writes it too, unchecked, when it sends /login/ to the default identity
// provider before this app runs: it is checked when it is read.
const RETURN_URL_KEY = 'waldur/auth/next';

// The first path segment, under the portal's base, of the pages that are a
// step of signing in or out: returning to one would sign in again, or out.
const SIGN_IN_STEP_SEGMENT =
  /^(login|logout|login_completed|login_failed|logout_completed|logout_failed|oauth_login_completed|saml2_discovery_completed|passkey-required)$/;

/**
 * `value` as an address to return to after sign-in, or undefined. Only this
 * origin's pages under the portal's base qualify, and not a step of signing
 * in or out: anything else would let a link send people off-site after they
 * log in, or round the sign-in again.
 */
export function safeReturnUrl(
  value: string | null | undefined,
  origin = window.location.origin,
  base: string = import.meta.env.BASE_URL,
): string | undefined {
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return undefined;
  }
  if (url.origin !== origin) return undefined;
  const basePath = base.endsWith('/') ? base : `${base}/`;
  if (!url.pathname.startsWith(basePath)) return undefined;
  const segment = url.pathname.slice(basePath.length).split('/')[0];
  if (SIGN_IN_STEP_SEGMENT.test(segment)) return undefined;
  return url.href;
}

/**
 * Remember the sign-in page's `?next=`, when it is one of this origin's. One
 * that is not still replaces an older request: it is the newer intent.
 */
export function rememberReturnUrl(search = window.location.search) {
  const params = new URLSearchParams(search);
  if (!params.has('next')) return;
  const next = safeReturnUrl(params.get('next'));
  if (next) {
    window.sessionStorage.setItem(RETURN_URL_KEY, next);
  } else {
    forgetReturnUrl();
  }
}

/** The page a micro-app asked to return to, if one is waiting. */
export const peekReturnUrl = () =>
  safeReturnUrl(window.sessionStorage.getItem(RETURN_URL_KEY));

/**
 * Forget the page a micro-app asked to return to. Whenever the portal records
 * a page of its own to come back to, the newer intent wins; and a note left
 * behind would otherwise send whoever signs in next in this tab to it.
 */
export const forgetReturnUrl = () =>
  window.sessionStorage.removeItem(RETURN_URL_KEY);

/** The page a micro-app asked to return to, removed as it is read. */
const takeReturnUrl = () => {
  const next = peekReturnUrl();
  forgetReturnUrl();
  return next;
};

/**
 * Leave the portal for the page a micro-app asked to return to, if one is
 * waiting. A full page load: the micro-app is a page of its own.
 */
export function returnToMicroApp(): boolean {
  const returnUrl = takeReturnUrl();
  if (!returnUrl) return false;
  window.location.replace(returnUrl);
  return true;
}

// The last page a visitor was sent back to without signing in, and when.
const RETURNED_KEY = 'waldur/auth/next_returned';
const RETURN_AGAIN_AFTER_MS = 5 * 60_000;

const wasJustReturnedTo = (url: string) => {
  const [at, ...rest] = (
    window.sessionStorage.getItem(RETURNED_KEY) ?? ''
  ).split(' ');
  return (
    rest.join(' ') === url && Date.now() - Number(at) < RETURN_AGAIN_AFTER_MS
  );
};

/**
 * Whether a visitor who opens the sign-in page with a session already stored
 * (another tab signed in, or the micro-app kept a session it could not use)
 * asks for a page to return to. It is remembered, so that it is still there
 * after the sign-in form if the session turns out to be dead.
 *
 * Not for a page they were sent back to moments ago: a micro-app that refuses
 * a session the portal accepts would otherwise bounce them forever.
 */
export function acceptReturnWithSession(
  search = window.location.search,
): boolean {
  if (!new URLSearchParams(search).has('next')) return false;
  rememberReturnUrl(search);
  const next = peekReturnUrl();
  if (!next) return false;
  if (wasJustReturnedTo(next)) {
    forgetReturnUrl();
    return false;
  }
  return true;
}

/** returnToMicroApp for a visitor who did not have to sign in. */
export function returnWithSession(): boolean {
  const next = peekReturnUrl();
  if (next) {
    window.sessionStorage.setItem(RETURNED_KEY, `${Date.now()} ${next}`);
  }
  return returnToMicroApp();
}

interface NavigationTarget {
  toState: string;
  toParams: object;
}

/**
 * Where a freshly logged-in user should land. Mirrors the profile-validity
 * guard in transitions.ts, but runs *before* navigating so the gate page is
 * reached in one hop instead of via a rejected transition. The intended page
 * is remembered the same way the guard remembers it, so the gate resumes it.
 */
export function resolvePostLoginTarget(
  user: User | undefined,
  intended: NavigationTarget,
): NavigationTarget {
  if (!user) {
    return intended;
  }
  if (needsPasskeyEnrollment(user)) {
    rememberBlockedNavigation(intended.toState, intended.toParams);
    return { toState: PASSKEY_GATE_STATE, toParams: {} };
  }
  if (!isUserValid(user)) {
    rememberBlockedNavigation(intended.toState, intended.toParams);
    return { toState: PROFILE_GATE_STATE, toParams: {} };
  }
  return intended;
}

// The login and callback URLs are replaced rather than pushed, so "back"
// never returns to a spent OAuth code or an empty sign-in form.
const REPLACE_LOCATION = { location: 'replace' as const };

/**
 * Navigates to the page the user wanted before logging in (or the default
 * one). Session state was already reset and the user refreshed by the login
 * hook (see core/authCoreSetup.ts), so no document reload is needed.
 */
export async function redirectOnSuccess() {
  const redirect = RedirectStorage.get();
  let intended: NavigationTarget = {
    toState: getLandingState(),
    toParams: {},
  };
  if (redirect && redirect.toState && redirect.toParams) {
    RedirectStorage.remove();
    if (!redirect.toState.startsWith('error')) {
      intended = { toState: redirect.toState, toParams: redirect.toParams };
    }
  }
  const target = resolvePostLoginTarget(getUser(store.getState()), intended);
  // A page outside the portal (a micro-app) asked to come back. With a gate
  // in the way (passkey enrolment, an incomplete profile) the request is left
  // waiting, and the gate page leaves for it once it is satisfied.
  if (target === intended && returnToMicroApp()) {
    RedirectStorage.remove();
    return;
  }
  try {
    await router.stateService.go(
      target.toState,
      target.toParams,
      REPLACE_LOCATION,
    );
  } catch {
    await router.stateService.go(getLandingState(), {}, REPLACE_LOCATION);
  }
}

// Without it a hidden tab would go on syncing chat as the user who signed
// out, and show their desktop notifications to whoever signs in next.
// No uuid when the session ended before its user loaded (a stored token that
// had died).
const sessionEndChannel = createTabChannel<{ userUuid?: string }>(
  'waldur/auth/session-ended',
);

// The Matrix client, the chat toasts and the desktop notifications follow the
// signed-in user, so this stops them too.
function forgetSession() {
  // The chat drawer and what a reload would restore of it belong to the
  // session that is ending.
  forgetDrawerSession();
  resetSessionState({ queries: false });
  forgetAnalyticsVisit();
}

function dropStoredSession() {
  clearImpersonationData();
  clearAuthTokens();
  // Belongs to the token that has just been dropped; leaving it behind would
  // describe the next account's session.
  AuthTokenExpiryStorage.remove();
}

export function clearAuthCache() {
  const userUuid = getUser(store.getState())?.uuid;
  const hadSession = Boolean(userUuid || AuthTokenStorage.get());
  forgetSession();
  dropStoredSession();
  if (hadSession) sessionEndChannel.post(userUuid ? { userUuid } : {});
}

/** Leaves the session when another tab of this browser ends it. */
export function followSessionEndInOtherTabs(): () => void {
  return sessionEndChannel.subscribe(({ userUuid }) => {
    const currentUuid = getUser(store.getState())?.uuid;
    if (!currentUuid) return;
    const perTab = ENV.authStorage === 'sessionStorage';
    // With shared storage every tab is in the one session that ended, even
    // one showing another user (opened before an impersonation). With per-tab
    // storage the other tab may be someone else's session.
    if (perTab && currentUuid !== userUuid) return;
    forgetSession();
    if (perTab) {
      dropStoredSession();
    } else {
      // Shared storage was cleared by the tab that ended the session, and a
      // tab that hears it late (a frozen one) would clear the next user's.
      // The request headers are fixed when built, so they are built again.
      initApiClient();
    }
    // Not clearAuthCache: telling the other tabs again would never end.
    router.stateService.go('login');
  });
}

export function localLogout() {
  clearAuthCache();
  router.stateService.go('login');
}

/** Signing out on purpose: what the user kept in the tab goes too. */
export function explicitLogout() {
  RedirectStorage.remove();
  forgetUserSessionData();
  forgetReturnUrl();
  localLogout();
}
