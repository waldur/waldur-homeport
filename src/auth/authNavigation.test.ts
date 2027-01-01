import { StateParams } from '@uirouter/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ENV } from '@/core/config';
import { router } from '@/router';
import { FakeBroadcastChannel } from '@/test/broadcastChannel';

const {
  clearImpersonationDataMock,
  isUserValidMock,
  resetSessionStateMock,
  forgetAnalyticsVisitMock,
  needsPasskeyEnrollmentMock,
  rememberBlockedNavigationMock,
  getUserMock,
  initApiClientMock,
} = vi.hoisted(() => ({
  clearImpersonationDataMock: vi.fn(),
  isUserValidMock: vi.fn(() => true),
  resetSessionStateMock: vi.fn(),
  forgetAnalyticsVisitMock: vi.fn(),
  needsPasskeyEnrollmentMock: vi.fn(() => false),
  rememberBlockedNavigationMock: vi.fn(),
  getUserMock: vi.fn(() => undefined),
  initApiClientMock: vi.fn(),
}));

vi.mock('@/core/api', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  initApiClient: initApiClientMock,
}));

vi.mock('@/user/UsersService', () => ({
  clearImpersonationData: clearImpersonationDataMock,
  isUserValid: isUserValidMock,
}));

vi.mock('@/workspace/selectors', () => ({
  getUser: getUserMock,
}));

vi.mock('./sessionReset', () => ({
  resetSessionState: resetSessionStateMock,
}));

vi.mock('@/navigation/cookies/cookieConsent', () => ({
  forgetAnalyticsVisit: forgetAnalyticsVisitMock,
}));

vi.mock('@/user/passkeys/enforcement', () => ({
  needsPasskeyEnrollment: needsPasskeyEnrollmentMock,
}));

vi.mock('@/user/blockedNavigation', () => ({
  rememberBlockedNavigation: rememberBlockedNavigationMock,
}));

// `@/router` is globally mocked (test/mocks/router.js).
import { setupAuthCore } from '../core/authCoreSetup';
import {
  AuthMethodStorage,
  AuthTokenStorage,
  ImpersonationStorage,
  RedirectStorage,
} from '../core/StorageManager';

import {
  storeRedirect,
  redirectOnSuccess,
  resolvePostLoginTarget,
  isSignInStep,
  clearAuthCache,
  localLogout,
  explicitLogout,
  rememberReturnUrl,
  safeReturnUrl,
  followSessionEndInOtherTabs,
  peekReturnUrl,
  returnToMicroApp,
  acceptReturnWithSession,
  returnWithSession,
} from './authNavigation';

// clearAuthTokens (called by clearAuthCache) now lives in waldur-auth-core
// and requires configureAuthCore() to have run — wire it to the same
// storage singletons this test asserts against.
setupAuthCore();

const REPLACE = { location: 'replace' };

// Node 25 ships an experimental top-level `localStorage` that conflicts with
// the one provided by jsdom; stub a plain in-memory shim so storage-backed
// managers behave deterministically (mirrors src/core/api.test.ts).
const installMemoryStorage = () => {
  const store = new Map<string, string>();
  const shim: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => (store.has(key) ? store.get(key)! : null),
    key: (i) => Array.from(store.keys())[i] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, String(value));
    },
  };
  vi.stubGlobal('localStorage', shim);
};

describe('authNavigation', () => {
  beforeEach(() => {
    installMemoryStorage();
    localStorage.clear();
    router.globals.params = {} as never;
    router.stateService.go = vi.fn();
    getUserMock.mockReturnValue(undefined);
    isUserValidMock.mockReturnValue(true);
    needsPasskeyEnrollmentMock.mockReturnValue(false);
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  describe('storeRedirect', () => {
    it('stores the pending toState/toParams from router.globals', () => {
      router.globals.params = {
        toState: 'project.details',
        toParams: { uuid: '1' },
      } as never;
      storeRedirect();
      expect(RedirectStorage.get()).toEqual({
        toState: 'project.details',
        toParams: { uuid: '1' },
      });
    });

    // A caller that hands go('login') the live router.globals.params as
    // toParams (useCurrentStateAndParams returns that very object) leaves it
    // pointing at itself once ui-router copies the login params into it in
    // place, and the LandingPage effect used to throw "Converting circular
    // structure to JSON" here.
    it('does not throw when toParams is the live StateParams itself', () => {
      const params = new StateParams({ uuid: 'offering-uuid' });
      Object.keys(params).forEach((key) => delete params[key]);
      Object.assign(params, {
        toState: 'public-offering-details',
        toParams: params,
      });
      router.globals.params = params as never;
      expect(() => storeRedirect()).not.toThrow();
      expect(RedirectStorage.get()).toEqual({
        toState: 'public-offering-details',
        toParams: {},
      });
    });

    it('stores a plain copy of StateParams toParams', () => {
      router.globals.params = new StateParams({
        toState: 'project.details',
        toParams: new StateParams({ uuid: '1' }),
      }) as never;
      storeRedirect();
      expect(RedirectStorage.get()).toEqual({
        toState: 'project.details',
        toParams: { uuid: '1' },
      });
    });

    it('does not store when toState is the default redirect state', () => {
      router.globals.params = {
        toState: 'profile.details',
        toParams: {},
      } as never;
      storeRedirect();
      expect(RedirectStorage.get()).toBeNull();
    });

    it('does not store when toState is an error state', () => {
      router.globals.params = {
        toState: 'errorPage.notFound',
        toParams: {},
      } as never;
      storeRedirect();
      expect(RedirectStorage.get()).toBeNull();
    });

    it('does not store when there is no pending toState', () => {
      router.globals.params = {} as never;
      storeRedirect();
      expect(RedirectStorage.get()).toBeNull();
    });
  });

  describe('resolvePostLoginTarget', () => {
    const intended = { toState: 'project.details', toParams: { uuid: '1' } };
    const user = { uuid: 'u1' } as any;

    it('keeps the intended page when no user is known', () => {
      expect(resolvePostLoginTarget(undefined, intended)).toEqual(intended);
      expect(rememberBlockedNavigationMock).not.toHaveBeenCalled();
    });

    it('keeps the intended page for a valid user', () => {
      expect(resolvePostLoginTarget(user, intended)).toEqual(intended);
      expect(rememberBlockedNavigationMock).not.toHaveBeenCalled();
    });

    it('sends an incomplete profile to profile-manage and remembers the page', () => {
      isUserValidMock.mockReturnValue(false);
      expect(resolvePostLoginTarget(user, intended)).toEqual({
        toState: 'profile-manage',
        toParams: {},
      });
      expect(rememberBlockedNavigationMock).toHaveBeenCalledWith(
        'project.details',
        { uuid: '1' },
      );
    });

    it('sends a user owing a passkey to the enrollment page first', () => {
      needsPasskeyEnrollmentMock.mockReturnValue(true);
      isUserValidMock.mockReturnValue(false);
      expect(resolvePostLoginTarget(user, intended)).toEqual({
        toState: 'profile-passkeys-required',
        toParams: {},
      });
      expect(isUserValidMock).not.toHaveBeenCalled();
    });
  });

  describe('isSignInStep', () => {
    it('counts the login form and the SSO callbacks', () => {
      expect(isSignInStep('login')).toBe(true);
      expect(isSignInStep('home.oauth_login_completed')).toBe(true);
    });

    it('counts every gate a fresh login is routed through', () => {
      const user = { uuid: 'u1' } as any;
      const intended = { toState: 'project.details', toParams: {} };
      needsPasskeyEnrollmentMock.mockReturnValueOnce(true);
      expect(isSignInStep(resolvePostLoginTarget(user, intended).toState)).toBe(
        true,
      );
      isUserValidMock.mockReturnValueOnce(false);
      expect(isSignInStep(resolvePostLoginTarget(user, intended).toState)).toBe(
        true,
      );
    });

    it('does not count pages the user chose', () => {
      expect(isSignInStep('project.details')).toBe(false);
      expect(isSignInStep('profile.details')).toBe(false);
    });
  });

  describe('redirectOnSuccess', () => {
    it('navigates to the stored redirect target, replacing the URL, and clears it', async () => {
      RedirectStorage.set({
        toState: 'project.details',
        toParams: { uuid: '1' },
      });
      await redirectOnSuccess();
      expect(router.stateService.go).toHaveBeenCalledTimes(1);
      expect(router.stateService.go).toHaveBeenCalledWith(
        'project.details',
        { uuid: '1' },
        REPLACE,
      );
      expect(RedirectStorage.get()).toBeNull();
    });

    it('resumes a page stored by storeRedirect from StateParams', async () => {
      router.globals.params = new StateParams({
        toState: 'public-offering-details',
        toParams: new StateParams({ uuid: 'offering-uuid' }),
      }) as never;
      storeRedirect();
      await redirectOnSuccess();
      expect(router.stateService.go).toHaveBeenCalledWith(
        'public-offering-details',
        { uuid: 'offering-uuid' },
        REPLACE,
      );
    });

    it('falls back to the default state when nothing was stored', async () => {
      await redirectOnSuccess();
      expect(router.stateService.go).toHaveBeenCalledWith(
        'profile.details',
        {},
        REPLACE,
      );
    });

    it('ignores a stored error state', async () => {
      RedirectStorage.set({ toState: 'errorPage.notFound', toParams: {} });
      await redirectOnSuccess();
      expect(router.stateService.go).toHaveBeenCalledWith(
        'profile.details',
        {},
        REPLACE,
      );
      expect(RedirectStorage.get()).toBeNull();
    });

    it('resolves the gate page against the signed-in user before navigating', async () => {
      getUserMock.mockReturnValue({ uuid: 'u1' } as any);
      isUserValidMock.mockReturnValue(false);
      RedirectStorage.set({
        toState: 'project.details',
        toParams: { uuid: '1' },
      });
      await redirectOnSuccess();
      expect(router.stateService.go).toHaveBeenCalledTimes(1);
      expect(router.stateService.go).toHaveBeenCalledWith(
        'profile-manage',
        {},
        REPLACE,
      );
      expect(rememberBlockedNavigationMock).toHaveBeenCalledWith(
        'project.details',
        { uuid: '1' },
      );
    });

    it('falls back to the default state when navigation to the stored target fails', async () => {
      RedirectStorage.set({
        toState: 'project.details',
        toParams: { uuid: '1' },
      });
      router.stateService.go = vi
        .fn()
        .mockRejectedValueOnce(new Error('unknown state'))
        .mockResolvedValueOnce(undefined);
      await redirectOnSuccess();
      expect(router.stateService.go).toHaveBeenNthCalledWith(
        2,
        'profile.details',
        {},
        REPLACE,
      );
    });
  });

  describe('clearAuthCache', () => {
    it('resets session state (keeping observed queries), impersonation data, and stored tokens', () => {
      AuthTokenStorage.set('some-token');
      AuthMethodStorage.set('local');

      clearAuthCache();

      // The authenticated layout may still be mounted on the session-expired
      // path; purging its queries would refetch them without a token.
      expect(resetSessionStateMock).toHaveBeenCalledWith({ queries: false });
      expect(forgetAnalyticsVisitMock).toHaveBeenCalledTimes(1);
      expect(clearImpersonationDataMock).toHaveBeenCalled();
      expect(AuthTokenStorage.get()).toBeNull();
      expect(AuthMethodStorage.get()).toBeNull();
    });
  });

  describe('a session ending in another tab', () => {
    const SESSION_CHANNEL = 'waldur/auth/session-ended';
    let stopFollowing: () => void;
    let otherTab: FakeBroadcastChannel;
    let heardByOtherTab: unknown[];

    beforeEach(() => {
      vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
      stopFollowing = followSessionEndInOtherTabs();
      heardByOtherTab = [];
      otherTab = new FakeBroadcastChannel(SESSION_CHANNEL);
      otherTab.onmessage = (event) => heardByOtherTab.push(event.data);
    });

    afterEach(() => {
      stopFollowing();
      otherTab.close();
      ENV.authStorage = 'localStorage';
    });

    it('tells the other tabs whose session ended', () => {
      getUserMock.mockReturnValue({ uuid: 'user-1' });
      clearAuthCache();
      expect(heardByOtherTab).toEqual([{ userUuid: 'user-1' }]);
    });

    it('tells nobody when there was no session', () => {
      clearAuthCache();
      expect(heardByOtherTab).toEqual([]);
    });

    // A stored token that has died before the user loaded (a 401 at boot)
    // ended the session every tab shares.
    it('tells the other tabs when only a token was left', () => {
      AuthTokenStorage.set('dead-token');
      clearAuthCache();
      expect(heardByOtherTab).toEqual([{}]);
    });

    // The Matrix client, the toasts and the desktop notifications all follow
    // the signed-in user, so resetting the session stops them in this tab.
    it("leaves the session when it is this tab's user", () => {
      getUserMock.mockReturnValue({ uuid: 'user-1' });

      otherTab.postMessage({ userUuid: 'user-1' });

      expect(resetSessionStateMock).toHaveBeenCalledWith({ queries: false });
      expect(forgetAnalyticsVisitMock).toHaveBeenCalledTimes(1);
      expect(initApiClientMock).toHaveBeenCalled();
      expect(router.stateService.go).toHaveBeenCalledWith('login');
      // Answering would make the two tabs end each other's session forever.
      expect(heardByOtherTab).toEqual([]);
    });

    // A frozen tab hears it late, maybe after the next person has signed in
    // in the other tab: the shared keys are theirs by then.
    it('leaves the shared storage to the tab that ended the session', () => {
      getUserMock.mockReturnValue({ uuid: 'user-1' });
      AuthTokenStorage.set('next-users-token');
      ImpersonationStorage.set('next-users-impersonation');
      RedirectStorage.set({ toState: 'project.details', toParams: {} });

      otherTab.postMessage({ userUuid: 'user-1' });

      expect(router.stateService.go).toHaveBeenCalledWith('login');
      expect(AuthTokenStorage.get()).toBe('next-users-token');
      expect(ImpersonationStorage.get()).toBe('next-users-impersonation');
      expect(RedirectStorage.get()).not.toBeNull();
      expect(clearImpersonationDataMock).not.toHaveBeenCalled();
    });

    // With per-tab storage this tab holds its own copy of the token.
    it("drops this tab's own token where every tab has its own storage", () => {
      ENV.authStorage = 'sessionStorage';
      vi.stubGlobal('sessionStorage', localStorage);
      getUserMock.mockReturnValue({ uuid: 'user-1' });
      AuthTokenStorage.set('this-tabs-token');

      otherTab.postMessage({ userUuid: 'user-1' });

      expect(AuthTokenStorage.get()).toBeNull();
      expect(clearImpersonationDataMock).toHaveBeenCalled();
      expect(heardByOtherTab).toEqual([]);
    });

    // Every tab shares one session: a tab opened before an impersonation
    // still holds the staff user, the impersonating tab the other user.
    it('leaves a shared session whoever this tab shows', () => {
      getUserMock.mockReturnValue({ uuid: 'staff-user' });

      otherTab.postMessage({ userUuid: 'impersonated-user' });

      expect(resetSessionStateMock).toHaveBeenCalledWith({ queries: false });
      expect(router.stateService.go).toHaveBeenCalledWith('login');
    });

    it('leaves a shared session that ended before its user loaded', () => {
      getUserMock.mockReturnValue({ uuid: 'user-1' });

      otherTab.postMessage({});

      expect(router.stateService.go).toHaveBeenCalledWith('login');
    });

    // With per-tab storage the other tab may be someone else's session.
    it("ignores another user's session where every tab has its own storage", () => {
      ENV.authStorage = 'sessionStorage';
      vi.stubGlobal('sessionStorage', localStorage);
      getUserMock.mockReturnValue({ uuid: 'user-2' });

      otherTab.postMessage({ userUuid: 'user-1' });
      otherTab.postMessage({});

      expect(resetSessionStateMock).not.toHaveBeenCalled();
      expect(forgetAnalyticsVisitMock).not.toHaveBeenCalled();
      expect(router.stateService.go).not.toHaveBeenCalled();
    });

    it('ignores it while signed out', () => {
      otherTab.postMessage({ userUuid: 'user-1' });

      expect(resetSessionStateMock).not.toHaveBeenCalled();
      expect(forgetAnalyticsVisitMock).not.toHaveBeenCalled();
      expect(router.stateService.go).not.toHaveBeenCalled();
    });
  });

  describe('localLogout', () => {
    it('clears the auth cache and navigates to the login state', () => {
      AuthTokenStorage.set('some-token');
      localLogout();
      expect(AuthTokenStorage.get()).toBeNull();
      expect(router.stateService.go).toHaveBeenCalledWith('login');
    });

    it('keeps what the user kept in the tab, for their return', () => {
      // A session that expired (a 401) ends here too.
      sessionStorage.setItem('waldur/user-session/app/draft:u1:c1', '{}');
      localLogout();
      expect(
        sessionStorage.getItem('waldur/user-session/app/draft:u1:c1'),
      ).toBe('{}');
      sessionStorage.clear();
    });
  });

  describe('explicitLogout', () => {
    it('clears any pending redirect before logging out', () => {
      RedirectStorage.set({
        toState: 'project.details',
        toParams: { uuid: '1' },
      });
      explicitLogout();
      expect(RedirectStorage.get()).toBeNull();
      expect(router.stateService.go).toHaveBeenCalledWith('login');
    });

    it('forgets what the user kept in the tab', () => {
      sessionStorage.setItem('waldur/user-session/app/draft:u1:c1', '{}');
      sessionStorage.setItem('waldur/other', '1');
      explicitLogout();
      expect(
        sessionStorage.getItem('waldur/user-session/app/draft:u1:c1'),
      ).toBeNull();
      expect(sessionStorage.getItem('waldur/other')).toBe('1');
      sessionStorage.clear();
    });
  });

  describe('returning to a page outside the portal', () => {
    const origin = 'https://portal.example';

    it('takes a page of this origin', () => {
      expect(
        safeReturnUrl('https://portal.example/ai-inference/keys/', origin),
      ).toBe('https://portal.example/ai-inference/keys/');
      expect(safeReturnUrl('/ai-inference/', origin)).toBe(
        'https://portal.example/ai-inference/',
      );
    });

    it('refuses other origins, so a link cannot send people off-site', () => {
      expect(safeReturnUrl('https://evil.example/', origin)).toBeUndefined();
      expect(safeReturnUrl('//evil.example/x', origin)).toBeUndefined();
      expect(safeReturnUrl('javascript:alert(1)', origin)).toBeUndefined();
    });

    it.each([
      ['another origin', 'https://evil.example/ai-inference/'],
      ['a protocol-relative URL', '//evil.example/ai-inference/'],
      ['a javascript: URL', 'javascript:alert(1)'],
      ['an unparseable value', 'http://[::1'],
      ['the sign-in page', '/login/'],
      ['the sign-in page without its slash', '/login'],
      ['the sign-out page', '/logout/'],
      ['a password or SAML2 callback', '/login_completed/abc/saml2/'],
      ['an OAuth/OIDC callback', '/oauth_login_completed/keycloak/?code=1'],
      ['the SAML2 discovery callback', '/saml2_discovery_completed/'],
      ['a failed sign-in', '/login_failed/'],
      ['a sign-out callback', '/logout_completed/'],
      ['the passkey interstitial', '/passkey-required/'],
      ['nothing', ''],
      ['null', null],
    ])('refuses %s', (_label, value) => {
      expect(safeReturnUrl(value, origin)).toBeUndefined();
    });

    it('keeps a page whose name only starts like a sign-in step', () => {
      expect(safeReturnUrl('/login-help/', origin)).toBe(
        'https://portal.example/login-help/',
      );
    });

    describe('under a base path (ASSET_PATH)', () => {
      const base = '/portal/';

      it('takes a page under the base', () => {
        expect(
          safeReturnUrl('/portal/ai-inference/keys/?x=1#h', origin, base),
        ).toBe('https://portal.example/portal/ai-inference/keys/?x=1#h');
      });

      it.each([
        ['outside the base', '/elsewhere/'],
        ['the base without its slash', '/portal'],
        ['a sibling sharing its prefix', '/portalx/ai-inference/'],
        ['its sign-in page', '/portal/login/'],
        ['its callback', '/portal/oauth_login_completed/keycloak/'],
      ])('refuses %s', (_label, value) => {
        expect(safeReturnUrl(value, origin, base)).toBeUndefined();
      });
    });

    it("remembers the sign-in page's next for the tab", () => {
      window.sessionStorage.clear();
      rememberReturnUrl(
        `?next=${encodeURIComponent(`${window.location.origin}/ai-inference/`)}`,
      );
      expect(window.sessionStorage.getItem('waldur/auth/next')).toBe(
        `${window.location.origin}/ai-inference/`,
      );
      window.sessionStorage.clear();
      rememberReturnUrl('?next=https%3A%2F%2Fevil.example%2F');
      expect(window.sessionStorage.getItem('waldur/auth/next')).toBeNull();
    });

    it('lets a refused next replace an older request, and no next keep it', () => {
      const page = `${window.location.origin}/ai-inference/`;
      window.sessionStorage.setItem('waldur/auth/next', page);
      // Back from an identity provider the user cancelled at: no next.
      rememberReturnUrl('');
      expect(window.sessionStorage.getItem('waldur/auth/next')).toBe(page);
      rememberReturnUrl('?next=%2Flogin%2F');
      expect(window.sessionStorage.getItem('waldur/auth/next')).toBeNull();
    });

    describe('after sign-in', () => {
      const NEXT = 'waldur/auth/next';
      const page = `${window.location.origin}/ai-inference/keys/?tab=all#billing`;
      const original = window.location;
      let replace: ReturnType<typeof vi.fn>;

      beforeEach(() => {
        window.sessionStorage.clear();
        replace = vi.fn();
        Object.defineProperty(window, 'location', {
          value: {
            origin: original.origin,
            href: original.href,
            pathname: original.pathname,
            search: '',
            hash: '',
            replace,
            assign: vi.fn(),
          },
          configurable: true,
        });
      });

      afterEach(() => {
        window.sessionStorage.clear();
        Object.defineProperty(window, 'location', {
          value: original,
          configurable: true,
        });
      });

      it('leaves the portal for the exact page, and forgets both requests', async () => {
        window.sessionStorage.setItem(NEXT, page);
        RedirectStorage.set({ toState: 'project.details', toParams: {} });

        await redirectOnSuccess();

        expect(replace).toHaveBeenCalledWith(page);
        expect(router.stateService.go).not.toHaveBeenCalled();
        expect(window.sessionStorage.getItem(NEXT)).toBeNull();
        expect(RedirectStorage.get()).toBeNull();
      });

      it('ignores a request that is not safe and lands as before', async () => {
        window.sessionStorage.setItem(NEXT, 'https://evil.example/');

        await redirectOnSuccess();

        expect(replace).not.toHaveBeenCalled();
        expect(router.stateService.go).toHaveBeenCalledWith(
          'profile.details',
          {},
          REPLACE,
        );
        expect(window.sessionStorage.getItem(NEXT)).toBeNull();
      });

      it.each([
        [
          'an incomplete profile',
          () => isUserValidMock.mockReturnValue(false),
          'profile-manage',
        ],
        [
          'a passkey to enrol',
          () => needsPasskeyEnrollmentMock.mockReturnValue(true),
          'profile-passkeys-required',
        ],
      ])(
        'keeps the request waiting behind %s',
        async (_label, arrange, gate) => {
          getUserMock.mockReturnValue({ uuid: 'u1' } as any);
          arrange();
          window.sessionStorage.setItem(NEXT, page);

          await redirectOnSuccess();

          expect(replace).not.toHaveBeenCalled();
          expect(router.stateService.go).toHaveBeenCalledWith(
            gate,
            {},
            REPLACE,
          );
          expect(peekReturnUrl()).toBe(page);
        },
      );

      describe('with a session already stored', () => {
        const page = `${window.location.origin}/micro-app-poc/?x=1`;
        const search = `?next=${encodeURIComponent(page)}`;

        afterEach(() => vi.useRealTimers());

        it('accepts a page of this origin, and keeps it', () => {
          expect(acceptReturnWithSession(search)).toBe(true);
          expect(peekReturnUrl()).toBe(page);
        });

        it('accepts nothing without next, whatever an earlier visit left', () => {
          rememberReturnUrl(search);
          expect(acceptReturnWithSession('')).toBe(false);
        });

        it('refuses another origin', () => {
          expect(acceptReturnWithSession('?next=https://evil.example/')).toBe(
            false,
          );
          expect(peekReturnUrl()).toBeUndefined();
        });

        it('does not send the visitor back to the same page at once', () => {
          vi.useFakeTimers();
          acceptReturnWithSession(search);
          expect(returnWithSession()).toBe(true);

          vi.advanceTimersByTime(60_000);
          expect(acceptReturnWithSession(search)).toBe(false);
          expect(peekReturnUrl()).toBeUndefined();
          expect(acceptReturnWithSession(`${search}%26y=2`)).toBe(true);

          vi.advanceTimersByTime(5 * 60_000);
          expect(acceptReturnWithSession(search)).toBe(true);
        });
      });

      it('lets the gate page leave for it once, then forgets it', () => {
        window.sessionStorage.setItem(NEXT, page);

        expect(returnToMicroApp()).toBe(true);
        expect(replace).toHaveBeenCalledWith(page);
        expect(returnToMicroApp()).toBe(false);
        expect(replace).toHaveBeenCalledTimes(1);
      });

      it('is forgotten on sign-out', () => {
        window.sessionStorage.setItem(NEXT, page);

        explicitLogout();

        expect(window.sessionStorage.getItem(NEXT)).toBeNull();
      });

      it('gives way to a portal page the sign-in page was asked to resume', () => {
        window.sessionStorage.setItem(NEXT, page);
        router.globals.params = {
          toState: 'project.details',
          toParams: { uuid: '1' },
        } as never;

        storeRedirect();

        expect(window.sessionStorage.getItem(NEXT)).toBeNull();
      });

      it('stays when the sign-in page has no portal page to resume', () => {
        window.sessionStorage.setItem(NEXT, page);

        storeRedirect();

        expect(window.sessionStorage.getItem(NEXT)).toBe(page);
      });
    });
  });
});
