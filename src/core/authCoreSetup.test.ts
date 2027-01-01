import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { configureAuthCore } from 'waldur-auth-core';

import { forgetReturnUrl, localLogout } from '@/auth/authNavigation';
import { resetSessionState } from '@/auth/sessionReset';
import { router } from '@/router';
import { UsersService } from '@/user/UsersService';

const mockIsAuthenticated = vi.fn(() => true);
vi.mock('waldur-auth-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('waldur-auth-core')>()),
  configureAuthCore: vi.fn(),
  isAuthenticated: () => mockIsAuthenticated(),
}));
// `@/router` is globally mocked (test/mocks/router.js); only authNavigation
// needs a local mock so we can assert on localLogout.
vi.mock('@/auth/authNavigation', () => ({
  forgetReturnUrl: vi.fn(),
  // The sign-in steps these tests use; the real list is tested with it.
  isSignInStep: (name: string) =>
    ['login', 'profile-manage', 'profile-passkeys-required'].includes(name),
  localLogout: vi.fn(),
}));
vi.mock('@/auth/sessionReset', () => ({ resetSessionState: vi.fn() }));
vi.mock('@/user/UsersService', () => ({
  UsersService: { refreshCurrentUser: vi.fn() },
}));

// Node 25 ships an experimental top-level `localStorage` that conflicts with
// jsdom's; onSessionExpired writes the redirect target there, so give it a
// plain in-memory shim (mirrors src/auth/authNavigation.test.ts).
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

describe('setupAuthCore', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    installMemoryStorage();
    mockIsAuthenticated.mockReturnValue(true);
    router.globals.$current.name = 'home';
    router.globals.transition = undefined;
    vi.mocked(configureAuthCore).mockClear();
    vi.mocked(localLogout).mockClear();
    vi.mocked(forgetReturnUrl).mockClear();
    vi.mocked(resetSessionState).mockClear();
    vi.mocked(UsersService.refreshCurrentUser).mockClear();
  });

  it('wires onSessionExpired to log out via authNavigation', async () => {
    const { setupAuthCore } = await import('./authCoreSetup');
    setupAuthCore();

    const config = vi.mocked(configureAuthCore).mock.calls[0][0];
    config.onSessionExpired();

    expect(localLogout).toHaveBeenCalledTimes(1);
  });

  // The portal page the session ended on is the newer intent: a micro-app's
  // request to come back, still waiting in the tab, must not win over it.
  it('forgets a waiting micro-app return when it records a portal page', async () => {
    const { setupAuthCore } = await import('./authCoreSetup');
    setupAuthCore();
    router.globals.$current.name = 'project.details';

    vi.mocked(configureAuthCore).mock.calls[0][0].onSessionExpired();

    expect(forgetReturnUrl).toHaveBeenCalledTimes(1);
  });

  it.each(['profile-manage', 'profile-passkeys-required'])(
    'keeps a micro-app return waiting behind the %s gate',
    async (gate) => {
      const { setupAuthCore } = await import('./authCoreSetup');
      setupAuthCore();
      router.globals.$current.name = gate;

      vi.mocked(configureAuthCore).mock.calls[0][0].onSessionExpired();

      expect(forgetReturnUrl).not.toHaveBeenCalled();
    },
  );

  it('keeps a waiting micro-app return while heading to the sign-in page', async () => {
    const { setupAuthCore } = await import('./authCoreSetup');
    setupAuthCore();
    router.globals.transition = {
      to: () => ({ name: 'login' }),
      targetState: () => ({ name: () => 'login', params: () => ({}) }),
    } as any;

    vi.mocked(configureAuthCore).mock.calls[0][0].onSessionExpired();

    expect(forgetReturnUrl).not.toHaveBeenCalled();
  });

  it('keeps a waiting micro-app return while still on the sign-in page', async () => {
    const { setupAuthCore } = await import('./authCoreSetup');
    setupAuthCore();
    router.globals.$current.name = 'login';

    vi.mocked(configureAuthCore).mock.calls[0][0].onSessionExpired();

    expect(forgetReturnUrl).not.toHaveBeenCalled();
  });

  describe('a second 401 after the logout', () => {
    // /users/me/ and /roles/ 401 together; the first call already logged out.
    const expireTwice = async (arrange: () => void) => {
      const { setupAuthCore } = await import('./authCoreSetup');
      setupAuthCore();
      const config = vi.mocked(configureAuthCore).mock.calls[0][0];
      config.onSessionExpired();
      vi.mocked(localLogout).mockClear();
      localStorage.setItem(
        'waldur/auth/redirect',
        JSON.stringify({
          toState: 'project.dashboard',
          toParams: { uuid: 'p' },
        }),
      );
      mockIsAuthenticated.mockReturnValue(false);
      arrange();
      config.onSessionExpired();
    };

    it('does nothing once the tab is on the login page', async () => {
      await expireTwice(() => {
        router.globals.$current.name = 'login';
        router.globals.params = { toState: '', toParams: {} } as any;
      });

      expect(localLogout).not.toHaveBeenCalled();
      expect(JSON.parse(localStorage.getItem('waldur/auth/redirect')!)).toEqual(
        { toState: 'project.dashboard', toParams: { uuid: 'p' } },
      );
    });

    it('does nothing while the login transition is still running', async () => {
      await expireTwice(() => {
        router.globals.transition = {
          to: () => ({ name: 'login' }),
          targetState: () => ({ name: () => 'login', params: () => ({}) }),
        } as any;
      });

      expect(localLogout).not.toHaveBeenCalled();
      expect(JSON.parse(localStorage.getItem('waldur/auth/redirect')!)).toEqual(
        { toState: 'project.dashboard', toParams: { uuid: 'p' } },
      );
    });

    it('still logs out a tab whose token was cleared elsewhere', async () => {
      await expireTwice(() => {
        router.globals.$current.name = 'organization.dashboard';
        router.globals.params = { uuid: 'o' } as any;
      });

      expect(localLogout).toHaveBeenCalledTimes(1);
      expect(JSON.parse(localStorage.getItem('waldur/auth/redirect')!)).toEqual(
        { toState: 'organization.dashboard', toParams: { uuid: 'o' } },
      );
    });
  });

  it('wires onLogin to reset the session and then load the new user', async () => {
    const { setupAuthCore } = await import('./authCoreSetup');
    setupAuthCore();

    const config = vi.mocked(configureAuthCore).mock.calls[0][0];
    await config.onLogin?.();

    expect(resetSessionState).toHaveBeenCalledTimes(1);
    expect(UsersService.refreshCurrentUser).toHaveBeenCalledTimes(1);
    // Reset must precede the fetch, or the fresh user would be wiped.
    expect(
      vi.mocked(resetSessionState).mock.invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(UsersService.refreshCurrentUser).mock.invocationCallOrder[0],
    );
  });

  it("forgets on login what another user kept in the tab, not the user's own", async () => {
    const { setupAuthCore } = await import('./authCoreSetup');
    setupAuthCore();
    sessionStorage.setItem('waldur/user-session/app/draft:u-before:c1', '{}');
    sessionStorage.setItem('waldur/user-session/app/draft:u-now:c2', '{}');
    vi.mocked(UsersService.refreshCurrentUser).mockResolvedValue({
      uuid: 'u-now',
    } as any);

    const config = vi.mocked(configureAuthCore).mock.calls[0][0];
    await config.onLogin?.();

    expect(
      sessionStorage.getItem('waldur/user-session/app/draft:u-before:c1'),
    ).toBeNull();
    expect(
      sessionStorage.getItem('waldur/user-session/app/draft:u-now:c2'),
    ).toBe('{}');
    sessionStorage.clear();
  });
});
