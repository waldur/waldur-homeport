import { useCurrentStateAndParams } from '@uirouter/react';
import { useState, FunctionComponent, useEffect, useRef } from 'react';

import { lazyComponent } from '@/core/lazyComponent';
import { matomoConfigured } from '@/core/matomo';
import { isFeatureVisible } from '@/features/connect';
import { DeploymentFeatures } from '@/FeaturesEnums';
import { useModal } from '@/modal/actions';
import { useSetUser, useUser } from '@/workspace/hooks';

import { rememberAnalyticsChoice } from './cookieConsent';
import { hasStoredDecision, setConsent } from './CookiesStorage';

const CookiesConsentDialog = lazyComponent(() =>
  import('./CookiesConsentDialog').then((module) => ({
    default: module.CookiesConsentDialog,
  })),
);

export const CookiesConsent: FunctionComponent = () => {
  const { state } = useCurrentStateAndParams();
  const { openDialog, closeDialog } = useModal();
  const user = useUser();
  const setUser = useSetUser();
  const userRef = useRef(user);
  const setUserRef = useRef(setUser);
  userRef.current = user;
  setUserRef.current = setUser;
  const [accepted, setAccepted] = useState(hasStoredDecision);

  const hideConsent = (onlyEssential: boolean) => {
    const current = userRef.current;
    // No analytics software: the only button dismisses the essential-cookies
    // notice. That is not a yes to analytics, so it is not uploaded.
    if (!onlyEssential && !matomoConfigured()) {
      setConsent('true');
      setAccepted(true);
      closeDialog();
      return;
    }
    rememberAnalyticsChoice(!onlyEssential, current, (saved) => {
      const latest = userRef.current;
      if (!latest || !current?.uuid || latest.uuid !== current.uuid) return;
      setUserRef.current({ ...latest, cookie_consent: saved });
    });
    setAccepted(true);
    closeDialog();
  };

  // Re-run only when consent or the route changes: a new hideConsent every
  // render would otherwise reopen the dialog on each re-render. The latest
  // user is read from a ref so accepting still uploads to the signed-in account.
  useEffect(() => {
    if (state.name === 'about.privacy') return;
    if (
      !accepted &&
      isFeatureVisible(DeploymentFeatures.enable_cookie_notice)
    ) {
      openDialog(CookiesConsentDialog, {
        resolve: {
          acceptAll: () => hideConsent(false),
          acceptEssential: () => hideConsent(true),
        },
        backdrop: 'static',
        keyboard: false,
      });
    }
  }, [accepted, state.name]);

  return null;
};
