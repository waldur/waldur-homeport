import { ReactNode, useState } from 'react';
import { formatJsx, translate } from 'waldur-i18n-runtime';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in
// packages/api-client/src/requestHelpers.ts.
import { usersPartialUpdate } from 'waldur-js-client';
import {
  BaseButton,
  buttonVariants,
  Card,
  CardContent,
  Checkbox,
} from 'waldur-ui';

import type { AccountStep } from './accountStep';
import { createPortalLinks } from './portalLinks';
import { profileFieldLabel } from './profileFieldLabels';
import { useCurrentUser, useReloadCurrentUser } from './useCurrentUser';
import { useManagedMutation } from './useManagedMutation';

const GateCard = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="m-auto w-full max-w-[480px] p-4">
    <Card>
      <CardContent className="flex flex-col items-start gap-4">
        <h1 className="m-0 text-lg font-semibold text-primary">{title}</h1>
        {children}
      </CardContent>
    </Card>
  </div>
);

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

const ProfileStep = ({
  appName,
  missingFields,
}: {
  appName: string;
  missingFields: string[];
}) => (
  <GateCard title={translate('Complete your profile')}>
    <p className="m-0 text-sm text-tertiary">
      {translate('Missing required fields: {fields}', {
        fields: missingFields.map(profileFieldLabel).join(', '),
      })}
    </p>
    {/* The sign-in page, not the profile page: with a session and an
        incomplete profile it opens the profile page, and that one comes back
        here once nothing is missing (docs/micro-apps.md). */}
    <a
      href={createPortalLinks(appName).login()}
      className={buttonVariants({ variant: 'primary', size: 'md' })}
    >
      {translate('Go to profile')}
    </a>
  </GateCard>
);

/** In place of an app's pages while something holds its user back. */
export const AccountGate = ({
  appName = '',
  pending,
}: {
  appName?: string;
  pending: AccountStep;
}) =>
  pending.step === 'terms' ? (
    <TermsStep appName={appName} />
  ) : (
    <ProfileStep appName={appName} missingFields={pending.missingFields} />
  );
