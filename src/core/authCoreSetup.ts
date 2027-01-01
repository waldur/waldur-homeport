import {
  configureAuthCore,
  forgetOtherUsersSessionData,
  isAuthenticated,
} from 'waldur-auth-core';
import { requestReauthentication } from 'waldur-shell';

import { isDemoPresetsEnabled } from '@/administration/demo-presets/gate';
import { startDemoReset } from '@/administration/demo-presets/resetState';
import {
  forgetReturnUrl,
  isSignInStep,
  localLogout,
} from '@/auth/authNavigation';
import { resetSessionState } from '@/auth/sessionReset';
import { router } from '@/router';
import { UsersService } from '@/user/UsersService';

import { ENV } from './config';
import {
  AuthTokenStorage,
  AuthMethodStorage,
  ImpersonationStorage,
  LanguageStorage,
  RedirectStorage,
} from './StorageManager';
import { cleanObject } from './utils';

/**
 * A portal page the session ended on is the newer intent than a micro-app's
 * request still waiting in the tab. A step of signing in is not: the sign-in
 * page itself, or a gate the micro-app's request is waiting behind.
 */
const forgetUnlessSignInStep = (stateName: string) => {
  if (!isSignInStep(stateName)) {
    forgetReturnUrl();
  }
};

/**
 * Wires waldur-auth-core to this app's router/storage/store. Must run once,
 * before the first API request goes out — loadPublicConfig() calls this as
 * its first step, ahead of initApiClient().
 */
export function setupAuthCore() {
  configureAuthCore({
    storage: {
      token: AuthTokenStorage,
      method: AuthMethodStorage,
      impersonation: ImpersonationStorage,
      language: LanguageStorage,
    },
    getApiEndpoint: () => ENV.apiEndpoint,
    isConfigLoaded: () => !!ENV.plugins,
    isOidcAccessTokenEnabled: () =>
      !!ENV.plugins?.WALDUR_CORE?.OIDC_ACCESS_TOKEN_ENABLED,
    onSessionExpired: () => {
      // /users/me/ and /roles/ are requested together, so one expired token
      // answers with two 401s. Once the first has dropped the token and is on
      // its way to the login page, the second has nothing left to do — and
      // running it anyway would overwrite the remembered destination with
      // the login page's own params.
      const pending = router.globals.transition;
      const headingToLogin = pending
        ? pending.to().name === 'login'
        : router.globals.$current.name === 'login';
      if (!isAuthenticated() && headingToLogin) {
        return;
      }
      if (router.globals.transition) {
        const target = router.globals.transition.targetState();
        RedirectStorage.set({
          toState: target.name(),
          toParams: target.params(),
        });
        forgetUnlessSignInStep(target.name());
      } else if (router.globals.$current.name === 'login') {
        // Still on the sign-in page: a micro-app's ?next= stays its target.
        RedirectStorage.set(router.globals.params as any);
      } else if (router.globals.$current.name) {
        RedirectStorage.set({
          toState: router.globals.$current.name,
          toParams: router.globals.params
            ? cleanObject(router.globals.params)
            : undefined,
        });
        forgetUnlessSignInStep(router.globals.$current.name);
      }
      localLogout();
    },
    // Start every session from a clean slate, then load the *new* user — the
    // cached getCurrentUser() would hand back whoever was signed in before.
    onLogin: async () => {
      resetSessionState();
      const user = await UsersService.refreshCurrentUser();
      // What someone else kept in the tab (a form's draft, left by a
      // session that expired) is not for this user.
      if (user?.uuid) forgetOtherUsersSessionData(user.uuid);
    },
    onDemoReset: (preset) => {
      if (isDemoPresetsEnabled()) {
        startDemoReset(preset);
      }
    },
    // A change the API refuses until the user confirms it is them: ask, in
    // "Confirm it's you" (ReauthenticationRoot), and hand back the grant.
    onReauthenticationRequired: requestReauthentication,
  });
}
