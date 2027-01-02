import { useState } from 'react';
import { formatJsx, translate } from 'waldur-i18n-runtime';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in
// packages/api-client/src/requestHelpers.ts.
import { usersPartialUpdate } from 'waldur-js-client';
import { BaseButton, Checkbox } from 'waldur-ui';

import type { AccountStep } from './accountStep';
import { GateCard } from './GateCard';
import { createPortalLinks } from './portalLinks';
import { ProfileStep } from './ProfileStep';
import { useCurrentUser, useReloadCurrentUser } from './useCurrentUser';
import { useManagedMutation } from './useManagedMutation';

/** A page of the portal in a new tab: the app stays open beside it. */
const NewTabLink = ({ href, children }: { href: string; children: string }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="text-brand hover:underline"
  >
    {children}
  </a>
);

const TermsStep = ({ appName }: { appName: string }) => {
  const user = useCurrentUser();
  const reloadUser = useReloadCurrentUser();
  const portal = createPortalLinks(appName);
  const [agreed, setAgreed] = useState(false);
  const { mutate, isPending } = useManagedMutation({
    mutationFn: () =>
      usersPartialUpdate({
        path: { uuid: user.uuid },
        body: { agree_with_policy: true },
      }),
    // The answer opens the app's pages, or asks for the profile next.
    refetch: reloadUser,
    errorMessage: translate('Unable to accept the terms of service.'),
  });
  return (
    <GateCard title={translate('Terms of service')}>
      <Checkbox
        checked={agreed}
        onCheckedChange={setAgreed}
        disabled={isPending}
        label={translate(
          'I agree to the <tos>Terms of Service</tos> and <pp>Privacy Policy</pp>',
          {
            tos: (text: string) => (
              <NewTabLink href={portal.page('/tos/')}>{text}</NewTabLink>
            ),
            pp: (text: string) => (
              <NewTabLink href={portal.page('/privacy/')}>{text}</NewTabLink>
            ),
          },
          formatJsx,
        )}
      />
      <BaseButton
        variant="primary"
        disabled={!agreed}
        disabledReason={
          agreed ? undefined : translate('Terms of service not accepted')
        }
        pending={isPending}
        onClick={() => mutate()}
        label={translate('Continue')}
      />
    </GateCard>
  );
};

/** In place of an app's pages while something holds its user back. */
export const AccountGate = ({
  appName = '',
  pending,
  protectedMethods,
}: {
  appName?: string;
  pending: AccountStep;
  /** The deployment's PROTECT_USER_DETAILS_FOR_REGISTRATION_METHODS. */
  protectedMethods?: string[];
}) =>
  pending.step === 'terms' ? (
    <TermsStep appName={appName} />
  ) : (
    <ProfileStep
      appName={appName}
      missingFields={pending.missingFields}
      protectedMethods={protectedMethods}
    />
  );
