import { CookieIcon } from '@phosphor-icons/react';
import { FC } from 'react';

import { BaseButton } from 'waldur-ui';

import { Link } from '@/core/Link';
import { matomoConfigured } from '@/core/matomo';
import { formatJsx, translate } from '@/i18n';
import { ModalDialog } from '@/modal/ModalDialog';

interface OwnProps {
  resolve: { acceptAll; acceptEssential };
}

export const CookiesConsentDialog: FC<OwnProps> = ({ resolve }) => {
  const hasAnalyticalSoftware = matomoConfigured();

  return (
    <ModalDialog
      title={
        hasAnalyticalSoftware
          ? translate('Optional cookies: Help us improve your experience')
          : translate(
              'Strictly necessary cookies: required for platform functionality',
            )
      }
      subtitle={
        <>
          <p>
            {hasAnalyticalSoftware
              ? translate(
                  'In addition to <b>strictly necessary cookies</b>, which are mandatory for the proper functioning of the platform, we also use <b>analytical cookies</b>. These cookies help us understand how users interact with the platform, allowing us to improve performance and user experience.',
                  { b: (s) => <b>{s}</b> },
                  formatJsx,
                )
              : translate(
                  'This site only uses <b>strictly necessary cookies</b>, which the platform needs to function correctly. These cookies enable you to log in, access secure areas, and navigate throughout the site. No other types of cookies are used.',
                  { b: (s) => <b>{s}</b> },
                  formatJsx,
                )}
          </p>
          <p className="mb-0">
            {translate(
              'For complete details, please see our <pp>Privacy policy</pp>.',
              {
                pp: (s: string) => (
                  <Link state="about.privacy" label={s} className="relative" />
                ),
              },
              formatJsx,
            )}
          </p>
        </>
      }
      iconNode={<CookieIcon weight="bold" />}
      iconColor="warning"
      closeButton={false}
      bodyClassName="pt-0 pb-8"
      footer={
        hasAnalyticalSoftware ? (
          <>
            <BaseButton
              onClick={resolve.acceptEssential}
              variant="tertiary"
              className="flex-1"
              label={translate('Deny analytical cookies')}
              size="lg"
            />
            <BaseButton
              onClick={resolve.acceptAll}
              className="flex-1"
              label={translate('Accept all')}
              variant="primary"
              size="lg"
            />
          </>
        ) : (
          <BaseButton
            onClick={resolve.acceptAll}
            className="w-full"
            label={translate('Accept & continue')}
            variant="primary"
            size="lg"
          />
        )
      }
    />
  );
};
