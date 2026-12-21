import { useCurrentStateAndParams } from '@uirouter/react';
import { FC, useEffect, useRef, useState } from 'react';
import {
  reviewerProfilesConnectOrcidCallback,
  reviewerProfilesMeRetrieve,
} from 'waldur-js-client';

import { takeOrcidReturn } from 'waldur-proposals';
import { AlertItem, BaseButton } from 'waldur-ui';

import { LoadingSpinner } from '@/core/LoadingSpinner';
import { Panel } from '@/core/Panel';
import { translate } from '@/i18n';
import { useTitle } from '@/navigation/title';
import { router } from '@/router';

const errorDetail = (e): string | undefined => {
  const data = e?.response?.data ?? e?.data;
  if (!data) return undefined;
  if (typeof data.detail === 'string') return data.detail;
  for (const key of ['state', 'code', 'non_field_errors']) {
    const value = data[key];
    if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
    if (typeof value === 'string') return value;
  }
  return undefined;
};

/** Back to the page the connection started on, or the portal's profile. */
const goBack = (returnTo: string | undefined) => {
  if (returnTo) {
    window.location.replace(returnTo);
  } else {
    void router.stateService
      .go(
        'profile-manage',
        { tab: 'reviewer-profile' },
        { location: 'replace' },
      )
      .catch(() => undefined);
  }
};

/**
 * Where ORCID returns the user after they authorize Waldur (the
 * deployment's `ORCID_REDIRECT_URI`). The code and state go to the backend,
 * which checks that this user started the connection for their profile and
 * exchanges the code itself; then the user goes back to where they started.
 */
export const OrcidCallbackPage: FC = () => {
  useTitle(translate('Connect ORCID'));
  const {
    params: { code, state, error },
  } = useCurrentStateAndParams();
  // Read once: taking it clears it, and the effect may run twice in dev.
  const returnTo = useRef<string | undefined>(undefined);
  const started = useRef(false);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    returnTo.current = takeOrcidReturn();
    if (error || !code || !state) {
      setFailure(
        error === 'access_denied'
          ? translate('ORCID access was not granted, so nothing was linked.')
          : translate('ORCID did not return an authorization code.'),
      );
      return;
    }
    (async () => {
      try {
        const { data: profile } = await reviewerProfilesMeRetrieve();
        await reviewerProfilesConnectOrcidCallback({
          path: { uuid: profile.uuid },
          body: { code, state },
        });
        goBack(returnTo.current);
      } catch (e) {
        setFailure(errorDetail(e) || translate('Unable to connect ORCID.'));
      }
    })();
  }, [code, state, error]);

  if (!failure) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <LoadingSpinner />
        <p>{translate('Connecting ORCID…')}</p>
      </div>
    );
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Panel
        cardBordered
        className="w-full max-w-[480px]"
        title={translate('Connect ORCID')}
      >
        <AlertItem
          type="floating"
          variant="error"
          title={translate('ORCID was not connected.')}
          body={failure}
          actions={
            <BaseButton
              variant="primary"
              label={translate('Back to your profile')}
              onClick={() => goBack(returnTo.current)}
            />
          }
        />
      </Panel>
    </div>
  );
};
