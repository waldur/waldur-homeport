import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAuthTokens, configureAuthCore } from 'waldur-auth-core';
import { LanguageUtilsService } from 'waldur-i18n-runtime';

import {
  bootstrapMicroApp,
  isRedirectingToSignIn,
  whenMicroAppBootstrapped,
  whenSessionHeaderKnown,
} from './bootstrap';

// A plain function, not vi.fn(): a spy reports the rejection of a promise
// it returned as a test error even when the caller handles it.
const runtimeConfig = vi.hoisted(() => ({
  fetch: (): Promise<any> => Promise.resolve({}),
}));

vi.mock('waldur-runtime-config', () => ({
  fetchRuntimeConfig: () => runtimeConfig.fetch(),
  getApiUrlFromMeta: () => 'https://api.example.org/',
}));
vi.mock('waldur-boot-splash', () => ({ saveSplashBranding: vi.fn() }));
vi.mock('waldur-auth-core', () => ({
  clearAuthTokens: vi.fn(),
  configureAuthCore: vi.fn(),
  initApiClient: vi.fn(),
}));

const deferred = <T>() => {
  let resolve: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve: (value: T) => resolve(value) };
};

const settled = async (promise: Promise<unknown>) => {
  let done = false;
  void promise.then(() => (done = true));
  await new Promise((r) => setTimeout(r));
  return done;
};

describe('whenMicroAppBootstrapped', () => {
  it('settles only once the config and the language have loaded', async () => {
    const config = deferred<any>();
    runtimeConfig.fetch = () => config.promise;
    const locale = deferred<{ default: Record<string, string> }>();

    void bootstrapMicroApp({ loadLocale: () => locale.promise });
    expect(await settled(whenMicroAppBootstrapped())).toBe(false);

    config.resolve({
      plugins: { WALDUR_CORE: {} },
      languageChoices: [{ code: 'et', label: 'Eesti' }],
      defaultLanguage: 'et',
    });
    expect(await settled(whenMicroAppBootstrapped())).toBe(false);

    locale.resolve({ default: {} });
    expect(await settled(whenMicroAppBootstrapped())).toBe(true);
    expect(LanguageUtilsService.getCurrentLanguage().code).toBe('et');
  });

  it('settles when there is no backend', async () => {
    runtimeConfig.fetch = () => Promise.reject(new TypeError('offline'));
    void bootstrapMicroApp();
    expect(await settled(whenMicroAppBootstrapped())).toBe(true);
  });
});

describe('requireSession', () => {
  it('hands a visitor with no session to onSessionExpired at once', () => {
    localStorage.removeItem('waldur/auth/token');
    const onSessionExpired = vi.fn();
    void bootstrapMicroApp({ requireSession: true, onSessionExpired });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(isRedirectingToSignIn()).toBe(true);
  });

  it('lets a signed-in visitor in', () => {
    localStorage.setItem('waldur/auth/token', 'abc');
    const onSessionExpired = vi.fn();
    void bootstrapMicroApp({ requireSession: true, onSessionExpired });
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(isRedirectingToSignIn()).toBe(false);
    localStorage.removeItem('waldur/auth/token');
  });

  // A dead token left in shared storage makes the portal's sign-in page take
  // the visitor for signed in: it sends them to its front page and the page
  // they were to come back to is lost.
  it('drops the dead session before leaving for sign-in', async () => {
    runtimeConfig.fetch = () => Promise.resolve({ plugins: {} });
    localStorage.setItem('waldur/auth/token_expires_at', '2026-01-01');
    localStorage.setItem('waldur/auth/impersonation', 'u2');
    let droppedFirst = false;
    const onSessionExpired = vi.fn(() => {
      droppedFirst =
        vi.mocked(clearAuthTokens).mock.calls.length === 1 &&
        localStorage.getItem('waldur/auth/token_expires_at') === null &&
        localStorage.getItem('waldur/auth/impersonation') === null;
    });
    vi.mocked(clearAuthTokens).mockClear();
    void bootstrapMicroApp({ onSessionExpired });
    await whenSessionHeaderKnown();

    vi.mocked(configureAuthCore).mock.lastCall![0].onSessionExpired();

    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(droppedFirst).toBe(true);
  });

  it('leaves a signed-out visitor alone without it', () => {
    localStorage.removeItem('waldur/auth/token');
    const onSessionExpired = vi.fn();
    void bootstrapMicroApp({ onSessionExpired });
    expect(onSessionExpired).not.toHaveBeenCalled();
    expect(isRedirectingToSignIn()).toBe(false);
  });

  // The session's header is Token or Bearer by the backend's
  // OIDC_ACCESS_TOKEN_ENABLED, which only the config request tells.
  describe('the session header', () => {
    const configWith = (core: Record<string, unknown>) => () =>
      Promise.resolve({
        plugins: { WALDUR_CORE: core },
        languageChoices: [],
        defaultLanguage: 'en',
      });
    const signedIn = (method: string) => {
      localStorage.setItem('waldur/auth/token', 'token');
      localStorage.setItem('waldur/auth/method', method);
    };
    const authCore = () => vi.mocked(configureAuthCore).mock.lastCall![0];

    afterEach(() => {
      localStorage.removeItem('waldur/auth/token');
      localStorage.removeItem('waldur/auth/method');
    });

    it('stays off until the config request has answered, which goes out without it', async () => {
      signedIn('keycloak');
      const config = deferred<any>();
      runtimeConfig.fetch = () => config.promise;
      vi.mocked(clearAuthTokens).mockClear();
      const onSessionExpired = vi.fn();
      void bootstrapMicroApp({ onSessionExpired });

      expect(authCore().isConfigLoaded()).toBe(false);
      authCore().onSessionExpired();
      expect(onSessionExpired).not.toHaveBeenCalled();
      expect(clearAuthTokens).not.toHaveBeenCalled();

      config.resolve({
        plugins: {},
        languageChoices: [],
        defaultLanguage: 'en',
      });
      await whenSessionHeaderKnown();
      expect(authCore().isConfigLoaded()).toBe(true);
    });

    it('is Bearer for an OIDC session where the backend says so', async () => {
      signedIn('keycloak');
      runtimeConfig.fetch = configWith({ OIDC_ACCESS_TOKEN_ENABLED: true });
      void bootstrapMicroApp({ onSessionExpired: vi.fn() });
      await whenSessionHeaderKnown();

      expect(authCore().isOidcAccessTokenEnabled()).toBe(true);
    });

    it.each(['keycloak', 'saml2', 'local'])(
      'a %s session that gets a 401 once the config loaded is dropped',
      async (method) => {
        signedIn(method);
        runtimeConfig.fetch = configWith({});
        vi.mocked(clearAuthTokens).mockClear();
        const onSessionExpired = vi.fn();
        void bootstrapMicroApp({ onSessionExpired });
        await whenSessionHeaderKnown();

        authCore().onSessionExpired();

        expect(clearAuthTokens).toHaveBeenCalledTimes(1);
        expect(onSessionExpired).toHaveBeenCalledTimes(1);
      },
    );

    // Without the config, an OIDC session may have gone out as Token: the
    // 401 proves nothing, and dropping it would sign every portal tab out.
    it('keeps an SSO session on a 401 when the config request failed', async () => {
      signedIn('keycloak');
      runtimeConfig.fetch = () => Promise.reject(new TypeError('offline'));
      vi.mocked(clearAuthTokens).mockClear();
      const onSessionExpired = vi.fn();
      void bootstrapMicroApp({ onSessionExpired });
      await whenSessionHeaderKnown();

      authCore().onSessionExpired();

      expect(clearAuthTokens).not.toHaveBeenCalled();
      expect(onSessionExpired).toHaveBeenCalledTimes(1);
    });

    it('stops waiting for a config request that hangs, and still takes a late answer', async () => {
      vi.useFakeTimers();
      try {
        signedIn('keycloak');
        const config = deferred<any>();
        runtimeConfig.fetch = () => config.promise;
        void bootstrapMicroApp({ onSessionExpired: vi.fn() });
        const known = vi.fn();
        void whenSessionHeaderKnown().then(known);

        await vi.advanceTimersByTimeAsync(9_000);
        expect(known).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(known).toHaveBeenCalledTimes(1);
        expect(authCore().isConfigLoaded()).toBe(true);
        expect(authCore().isOidcAccessTokenEnabled()).toBe(false);

        config.resolve({
          plugins: { WALDUR_CORE: { OIDC_ACCESS_TOKEN_ENABLED: true } },
          languageChoices: [],
          defaultLanguage: 'en',
        });
        await vi.advanceTimersByTimeAsync(0);
        expect(authCore().isOidcAccessTokenEnabled()).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    // The 401 may answer a request sent as Token before the config came.
    it.each([
      ['keeps an SSO session', 'keycloak', 0],
      ['drops a password session', 'local', 1],
    ])(
      '%s on a 401 after a config answer that came too late',
      async (_, method, drops) => {
        vi.useFakeTimers();
        try {
          signedIn(method);
          const config = deferred<any>();
          runtimeConfig.fetch = () => config.promise;
          vi.mocked(clearAuthTokens).mockClear();
          const onSessionExpired = vi.fn();
          void bootstrapMicroApp({ onSessionExpired });
          await vi.advanceTimersByTimeAsync(10_000);
          config.resolve({
            plugins: { WALDUR_CORE: { OIDC_ACCESS_TOKEN_ENABLED: true } },
            languageChoices: [],
            defaultLanguage: 'en',
          });
          await vi.advanceTimersByTimeAsync(0);

          authCore().onSessionExpired();

          expect(clearAuthTokens).toHaveBeenCalledTimes(drops);
          expect(onSessionExpired).toHaveBeenCalledTimes(1);
        } finally {
          vi.useRealTimers();
        }
      },
    );

    it('drops a password session on a 401 when the config request failed', async () => {
      signedIn('local');
      runtimeConfig.fetch = () => Promise.reject(new TypeError('offline'));
      vi.mocked(clearAuthTokens).mockClear();
      void bootstrapMicroApp({ onSessionExpired: vi.fn() });
      await whenSessionHeaderKnown();

      authCore().onSessionExpired();

      expect(clearAuthTokens).toHaveBeenCalledTimes(1);
    });
  });
});
