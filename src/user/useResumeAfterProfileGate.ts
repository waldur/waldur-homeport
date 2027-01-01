import { useEffect, useMemo, useRef } from 'react';

import { peekReturnUrl, returnToMicroApp } from '@/auth/authNavigation';
import { router } from '@/router';

import {
  clearBlockedNavigation,
  getBlockedNavigation,
  getStateLabel,
} from './blockedNavigation';

interface ProfileGateState {
  /** The signed-in user's own profile, where the gate sends them. */
  isPersonal: boolean;
  /** The user and their profile completeness have loaded. */
  loaded: boolean;
  /** Nothing is missing from the profile any more. */
  isValid: boolean;
}

/**
 * Takes the user on from the profile-completion gate once their profile is
 * complete: back to the micro-app their sign-in came from, or else to the page
 * the gate stopped them on. Returns that page, for the banner to name.
 */
export const useResumeAfterProfileGate = ({
  isPersonal,
  loaded,
  isValid,
}: ProfileGateState) => {
  // Read once on mount: the gate stores the intent just before redirecting here.
  const blockedPage = useMemo(() => {
    const blocked = getBlockedNavigation();
    return blocked
      ? { ...blocked, label: getStateLabel(blocked.toState) }
      : undefined;
  }, []);

  // A micro-app the sign-in came from waits to be returned to, in place of a
  // page of the portal. Read once on mount, as blockedPage is.
  const hasReturnUrl = useMemo(() => Boolean(peekReturnUrl()), []);

  // Only if they were *seen* blocked here: a server-side 428 can redirect
  // someone who already looks valid, and resuming on mount would loop back
  // into that 428.
  const wasBlocked = useRef(false);
  useEffect(() => {
    if (!isPersonal || (!blockedPage && !hasReturnUrl)) {
      return;
    }
    // Not loaded yet: `isValid` is false for lack of data, not because the
    // user is actually blocked, so recording it here would be wrong.
    if (!loaded) {
      return;
    }
    if (!isValid) {
      wasBlocked.current = true;
      return;
    }
    if (wasBlocked.current) {
      clearBlockedNavigation();
      if (returnToMicroApp() || !blockedPage) {
        return;
      }
      router.stateService.go(blockedPage.toState, blockedPage.toParams);
    }
  }, [isPersonal, isValid, loaded, blockedPage, hasReturnUrl]);

  return blockedPage;
};
