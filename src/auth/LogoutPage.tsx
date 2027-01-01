/*
 * For security reasons, third-party authentication backends, such as SAML2,
 * expect that when user is logged out, he is redirected to the logout URL so that
 * user session would be cleaned both in Waldur and authentication backend.
 *
 * Consider the following workflow:
 *
 * 1) When login is completed, authentication method is persisted in backend session.
 * 2) Authentication token and authentication method is cleaned up in the auth storage.
 * 3) User is redirected to the logout URL returned from REST API.
 * 4) After user is successfully logged out from third-party authentication backend,
 * such as SAML2, he is redirected back to the HomePort.
 */
import { useRouter } from '@uirouter/react';
import { useEffect, FunctionComponent } from 'react';
import { apiAuthLogout } from 'waldur-js-client';

import { forgetUserSessionData } from 'waldur-auth-core';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { RedirectStorage } from '@/core/StorageManager';
import { translate } from '@/i18n';
import { closeDesktopNotifications } from '@/matrix/chat/desktopNotifications';

import { clearAuthCache, forgetReturnUrl } from './authNavigation';
import { releaseSession } from './releaseSession';

export const LogoutPage: FunctionComponent = () => {
  const router = useRouter();
  useEffect(() => {
    // Signing out on purpose: what the user typed and kept in the tab (a
    // form's draft) is not for whoever uses the tab next. A session that
    // merely ends keeps it for the user's return.
    forgetUserSessionData();
    void releaseSession().then(() =>
      apiAuthLogout().then((response) => {
        RedirectStorage.remove();
        forgetReturnUrl();
        clearAuthCache();
        // The redirect below can unload the page before the chat's own close
        // on user change runs; this posts to the worker at once.
        void closeDesktopNotifications();
        if (typeof response.data === 'object' && response.data.logout_url) {
          document.location.href = response.data.logout_url;
        } else {
          router.stateService.go('login');
        }
      }),
    );
  }, []);
  return (
    <div className="text-center">
      <LoadingSpinner />
      <h3>{translate('User is being logged out.')}</h3>
    </div>
  );
};
