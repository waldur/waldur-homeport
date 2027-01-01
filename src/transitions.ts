import { RejectType } from '@uirouter/react';

import store from '@/store/store';

import {
  acceptReturnWithSession,
  clearAuthCache,
  forgetReturnUrl,
  isSignInStep,
  resolvePostLoginTarget,
  returnWithSession,
} from './auth/authNavigation';
import * as AuthService from './auth/AuthService';
import { getLandingState } from './auth/landingState';
import { MatomoInstance } from './core/matomo';
import { isStateVisible } from './core/stateVisibility';
import {
  GroupInvitationTokenStorage,
  RedirectStorage,
} from './core/StorageManager';
import { cleanObject } from './core/utils';
import { getCustomer } from './customer/utils';
import { DrawerService } from './drawer/actions';
import {
  getErrorStatus,
  goToErrorPage,
  setPrevParams,
  setPrevState,
} from './error/utils';
import { isFeatureVisible } from './features/connect';
import { MarketplaceFeatures } from './FeaturesEnums';
import { translate } from './i18n';
import { ModalService } from './modal/actions';
import { getDocumentTitleBase } from './navigation/documentTitle';
import { isDescendantOf } from './navigation/useTabs';
import { router } from './router';
import { NotifyService } from './store/notify';
import {
  clearBlockedNavigation,
  isResumableState,
} from './user/blockedNavigation';
import { UsersService } from './user/UsersService';
import {
  checkHasServiceProviderRole,
  checkIsServiceManagerOnly,
  checkIsStaffOrSupport,
  getCustomer as getWorkspaceCustomer,
} from './workspace/selectors';

// Deregistration functions of the hooks currently attached.
let attachedHooks: Array<() => void> = [];

// Wraps a hook registrar, keeping its signature, so that the hooks it
// registers can be removed when the transitions are attached again.
const tracked = <F extends (...args: any[]) => any>(register: F): F =>
  ((...args: Parameters<F>) => {
    const deregister = register(...args);
    if (typeof deregister === 'function') {
      attachedHooks.push(deregister);
    }
    return deregister;
  }) as F;

/**
 * Registers the app's router transition hooks. Calling it again replaces the
 * hooks attached before instead of adding a second set, so each hook runs
 * once per transition however often the bootstrap runs.
 */
export function attachTransitions() {
  attachedHooks.forEach((deregister) => deregister());
  attachedHooks = [];
  const { transitionService } = router;
  const hooks = {
    onBefore: tracked(transitionService.onBefore.bind(transitionService)),
    onStart: tracked(transitionService.onStart.bind(transitionService)),
    onSuccess: tracked(transitionService.onSuccess.bind(transitionService)),
    onError: tracked(transitionService.onError.bind(transitionService)),
  };

  hooks.onSuccess({}, function (transition) {
    ModalService.close();
    // A docked drawer, such as the chats, stays open beside the next page.
    // The first page of a load leaves no page behind: a chat drawer reopened
    // after a reload (RestoreOpenDrawer) stays.
    if (transition.from().name) {
      DrawerService.closeOnNavigation();
    }
  });

  hooks.onSuccess({}, function () {
    document['scrollTop'] = 0;
    const wrapper = document.querySelector('#wrapper');
    if (wrapper) {
      wrapper.scrollTop = 0;
    }
  });

  // Check profile validity for ALL authenticated users, regardless of route auth setting
  hooks.onBefore(
    {
      to: () => AuthService.isAuthenticated(),
    },
    async (transition) => {
      // Allow access to profile management and auth-related states
      const allowedStates = [
        'profile-manage',
        'profile-manage-container',
        'about',
        'errorPage',
        'invitation-accept',
        'invitation-approve',
        'invitation-reject',
        // Unsubscribing from chat mail never waits for a profile to be fixed.
        'chat-email-unsubscribe',
        'supportFeedback',
        'user-email-change',
        'login',
        'logout',
        'home.login_completed',
        'home.oauth_login_completed',
        'home.login_failed',
        'home.logout_completed',
        'home.logout_failed',
        // The enrollment interstitial itself, or the hook below would send
        // the user to the page they are already on, forever.
        'profile-passkeys-required',
      ];
      const toStateName = transition.to().name;
      if (
        allowedStates.some(
          (name) => toStateName === name || toStateName.startsWith(name + '.'),
        )
      ) {
        return;
      }

      // Preserve group invitation token before potential redirect to profile-manage
      if (toStateName === 'user-group-invitation') {
        const token = transition.params().token;
        if (token) {
          GroupInvitationTokenStorage.set(token);
        }
      }

      try {
        // The gate rules (passkey enforcement first, then profile validity)
        // live in resolvePostLoginTarget so the login flow and this guard can
        // never disagree about where a user must go first. Kept as a single
        // hook: transitions.test.ts locates the profile-validity hook as "the
        // first onBefore with a `to` criteria", so adding a second one ahead
        // of it silently retargets that test at the wrong callback.
        const user = await UsersService.getCurrentUser();
        const target = resolvePostLoginTarget(user, {
          toState: toStateName,
          toParams: transition.params(),
        });
        if (target.toState === toStateName) {
          return;
        }
        return transition.router.stateService.target(target.toState);
      } catch {
        // No token any more: the request answered 401 and the response
        // interceptor has already logged out and started its own transition
        // to `login` (onSessionExpired in core/authCoreSetup.ts). A redirect
        // from here would enter `login` a second time — ui-router builds a
        // redirect from this transition's original `from` path, unaware that
        // the interceptor's transition already finished — and the login view
        // config registered twice is only unregistered once on the next
        // login, so the landing page stays on screen while the address bar
        // already shows the destination. Remember where the user was going
        // and let the interceptor's transition land alone.
        if (!AuthService.isAuthenticated()) {
          RedirectStorage.set({
            toState: toStateName,
            toParams: cleanObject(transition.params()),
          });
          // The newer intent than a micro-app's request still waiting in
          // the tab.
          forgetReturnUrl();
          return false;
        }
        return transition.router.stateService.target('errorPage.serverError');
      }
    },
  );

  // A service provider manager with no other role in the organization may read
  // only its identity (waldur/waldur-mastermind#396). Whatever led them into
  // the organization — the Organizations list, header search, a breadcrumb or a
  // bookmark — they land in the provider workspace instead of an empty page.
  hooks.onBefore(
    { to: (state) => isDescendantOf('organization', state.self) },
    async (transition) => {
      if (!AuthService.isAuthenticated()) {
        return;
      }
      const uuid = transition.params().uuid;
      const user = await UsersService.getCurrentUser().catch(() => undefined);
      // Only a service provider role can lead here, so nobody else pays for the
      // request below.
      if (
        !uuid ||
        !user ||
        checkIsStaffOrSupport(user) ||
        !checkHasServiceProviderRole({ uuid }, user)
      ) {
        return;
      }
      // Mastermind decides "manager only". Moving within an organization that is
      // already loaded reads the flag from the store, so only entering one costs
      // a request; a failed lookup leaves the route to its own resolve, which
      // shows the right error page.
      const loaded = getWorkspaceCustomer(store.getState());
      const customer =
        loaded?.uuid === uuid
          ? loaded
          : await getCustomer(uuid, ['is_service_provider_manager_only']).catch(
              () => undefined,
            );
      if (checkIsServiceManagerOnly(customer)) {
        return transition.router.stateService.target(
          'marketplace-provider-dashboard',
          { uuid },
        );
      }
    },
  );

  // If state parent is `auth` and user does not have authentication token,
  // he should be redirected to login page.

  hooks.onStart(
    {
      to: (state) =>
        state.data && state.data.auth && !AuthService.isAuthenticated(),
    },
    (transition) => {
      const toStateName = transition.to().name;

      // Show message and store token for group invitation
      if (toStateName === 'user-group-invitation') {
        const token = transition.params().token;
        if (token) {
          GroupInvitationTokenStorage.set(token);
          NotifyService.warning(
            translate('Authentication required'),
            translate('Please log in to request access to this organization.'),
          );
        }
      }

      // If `catalogue_only` feature is enabled, user should be redirected to marketplace landing page.
      // Except a page that has to survive the login, such as an OAuth client's request.
      if (
        isFeatureVisible(MarketplaceFeatures.catalogue_only) &&
        !transition.to().data?.keepThroughLogin
      ) {
        return transition.router.stateService.target(
          'public.marketplace-landing',
        );
      } else {
        return transition.router.stateService.target(
          'login',
          {
            toState: transition.to().name,
            toParams: cleanObject(transition.params()),
          },
          { location: 'replace' },
        );
      }
    },
  );
  // If state data has `anonymous` flag and user has authentication token,
  // he is redirected to dashboard.

  hooks.onStart(
    {
      to: (state) =>
        state.data && state.data.anonymous && AuthService.isAuthenticated(),
    },
    async (transition) => {
      const { stateService } = transition.router;
      const landing = { toState: getLandingState(), toParams: {} };
      // Only the page load itself: later on, the address may be another
      // page's, with a `next` of its own.
      if (
        transition.to().name !== 'login' ||
        transition.from().name ||
        !acceptReturnWithSession()
      ) {
        return stateService.target(landing.toState);
      }
      // A stored token is not yet a session: only the backend knows.
      let user;
      try {
        user = await UsersService.getCurrentUser();
      } catch {
        // On a 401 the response interceptor has dropped the token. Its own
        // move to the sign-in page is ignored by UI-Router, as this one is
        // pending: let it go on to the form, where the request waits.
        return AuthService.isAuthenticated()
          ? stateService.target(landing.toState)
          : undefined;
      }
      // A gate (passkey enrolment, an incomplete profile) comes first and
      // returns to the waiting page itself.
      const target = resolvePostLoginTarget(user, landing);
      if (target === landing && returnWithSession()) {
        return false;
      }
      return stateService.target(target.toState, target.toParams);
    },
  );
  // If the state, or a state it is nested in, names a feature that is
  // disabled, the user is redirected to the feature-disabled empty state. A
  // child's own `data.feature` replaces the one it inherits, so the parents
  // are checked too: a tab of a feature cannot be reached by a deep link while
  // the section it belongs to is off.

  hooks.onStart(
    {
      to: (state) => !isStateVisible(state.name),
    },
    (transition) =>
      transition.router.stateService.target(
        transition.options().custom?.fallbackState ||
          'errorPage.featureDisabled',
        undefined,
        { location: false },
      ),
  );

  // Check resolvers before entering to a state
  hooks.onBefore({}, async (transition) => {
    // The whole destination path, ancestors included. This used to climb
    // `parent` from the state *declaration*, which stops at any state named
    // with UI-Router's dot notation: UI-Router records the parent on its
    // internal state object and never on the declaration. So a deep link into
    // `organization-billing.billing` found no resolver to await and evaluated
    // permissions against an empty store, denying the page to its owner (#301).
    const nodes = transition.treeChanges().to;

    // Permission predicates run synchronously in the onStart hook below but
    // may depend on data produced by async resolvers. Awaiting those tokens
    // here ensures a fresh deep-link doesn't evaluate permissions against
    // undefined state.
    const awaitedTokens = [
      'fetchCustomer',
      'project',
      'infosystemLoaded',
    ].filter((token) =>
      nodes.some((node) =>
        node.resolvables?.some((resolvable) => resolvable.token === token),
      ),
    );

    if (awaitedTokens.length === 0) return;

    await Promise.all(
      awaitedTokens.map((token) => transition.injector().getAsync(token)),
    );
  });

  hooks.onStart(
    {
      to: (state, transition) =>
        state.data &&
        state.data.permissions &&
        !state.data.permissions.every((permission) => {
          try {
            // The transition carries route params. Guards that only need the
            // store ignore the second argument.
            return permission(store.getState(), transition);
          } catch {
            // Swallow errors if permission check fails.
            return true;
          }
        }),
    },
    (transition) =>
      transition.router.stateService.target(
        transition.options().custom?.fallbackState || 'errorPage.noPermission',
        undefined,
        // `location: false` keeps the address that was denied. The error states
        // have no url of their own, so without it the address bar is rewritten
        // to '/', the url router re-matches that against the `*path` catch-all,
        // and the access-denied page the guard just chose is replaced by the
        // generic 404 — which reads as a broken link rather than a refusal.
        { location: false },
      ),
  );

  hooks.onError({}, (transition) => {
    const error = transition.error();

    // A transition also "fails" when it is superseded by a newer one, aborted
    // by a hook, or ignored because it went nowhere — the user clicked a second
    // link, or the same one twice. Only a genuine error is worth redirecting;
    // sending the rest to the 404 page would cancel navigation they asked for.
    if (error?.type !== RejectType.ERROR) {
      return;
    }

    // UI-Router defines `onError` with LOG_REJECTED_RESULT, which ignores a
    // hook's return value, so the TargetState this used to return never
    // navigated anywhere: a deep link whose resolve rejected was left showing a
    // blank page. The redirect has to be issued imperatively, the way
    // goToNotFound() does it.
    const goTo = (name: string, params?, options?) => {
      transition.router.stateService.go(name, params, options).catch(() => {
        // Superseded by the user's next navigation; nothing to report.
      });
    };

    // Erred state is terminal, user should not be redirected from erred state to login
    // so that he would be able to read error message details
    if (getErrorStatus(error.detail) === 401) {
      RedirectStorage.set({
        toState: transition.to().name,
        toParams: transition.to().params,
      });
      // As in authCoreSetup's onSessionExpired: a return waiting behind a
      // sign-in step or gate page is still the one to resume.
      if (!isSignInStep(transition.to().name)) {
        forgetReturnUrl();
      }
      clearAuthCache();
      return goTo('login');
    }
    if (goToErrorPage(error.detail, transition.router.stateService)) {
      return;
    }
    if (error['redirectTo'] && error['status'] !== -1) {
      return goTo(error['redirectTo']);
    }
    // `location: false` keeps the address that produced the error; the
    // error states have no url of their own, so the address bar would
    // otherwise be rewritten to '/' while the 404 page is displayed.
    return goTo('errorPage.notFound', undefined, { location: false });
  });

  hooks.onStart({}, (transition) => {
    const fromName = transition.from().name;
    if (fromName) {
      setPrevState(fromName);
      setPrevParams(transition.params('from'));
    }
  });

  // Reaching a gated page means the user is through the gate: intent is spent.
  hooks.onSuccess({}, (transition) => {
    if (isResumableState(transition.to().name)) {
      clearBlockedNavigation();
    }
  });

  hooks.onSuccess({}, () => {
    if (MatomoInstance) {
      // Matomo defaults to document.title, which carries the unread prefix.
      MatomoInstance.trackPageView({ documentTitle: getDocumentTitleBase() });
    }
  });

  // Remember the last page worth returning to after an expired session.
  // isResumableState skips profile, error, login and home states, so gate
  // pages (profile-manage, the passkey interstitial) — where the user was
  // *sent*, not where they were going — are never stored as a destination.
  hooks.onSuccess({}, (transition) => {
    if (
      transition.to().data?.auth &&
      isResumableState(transition.to().name) &&
      !Object.prototype.hasOwnProperty.call(transition.params(), 'toState')
    ) {
      RedirectStorage.set({
        toState: transition.to().name,
        toParams: transition.params(),
      });
      // Once the user is on a page of the portal, a micro-app's request to
      // come back after an earlier sign-in is stale. Gate pages are never
      // resumable, so a request waiting behind one is kept.
      forgetReturnUrl();
    }
  });
}
