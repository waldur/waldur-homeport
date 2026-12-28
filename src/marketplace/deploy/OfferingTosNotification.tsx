import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { marketplaceOfferingTermsOfServiceList } from 'waldur-js-client';

import { STALE_TIME } from '@/core/constants';
import { ExternalLink } from '@/core/ExternalLink';
import { formatJsx, translate } from '@/i18n';

import { ProviderTermsOfService } from './ProviderTermsOfService';

interface OfferingTosNotificationProps {
  offering: {
    uuid: string;
    privacy_policy_link?: string;
  };
}

export const OfferingTosNotification: FC<OfferingTosNotificationProps> = ({
  offering,
}) => {
  const { data: tosData, isLoading } = useQuery({
    queryKey: ['offering-tos', offering.uuid],
    queryFn: () =>
      marketplaceOfferingTermsOfServiceList({
        query: { offering_uuid: offering.uuid, is_active: true },
      }).then((response) => response.data),
    staleTime: STALE_TIME,
  });

  const activeTos = useMemo(() => {
    if (!tosData?.length) return null;
    return tosData.find((tos) => tos.is_active) || tosData[0];
  }, [tosData]);

  if (isLoading) {
    return null;
  }

  const hasTos =
    activeTos?.terms_of_service || activeTos?.terms_of_service_link;
  const hasPrivacyPolicy = offering.privacy_policy_link;

  if (!hasTos && !hasPrivacyPolicy) {
    return null;
  }

  if (hasTos && hasPrivacyPolicy) {
    return (
      <p className="text-center text-quinary text-sm mb-0">
        {translate(
          'Project members accept the provider’s <tos>terms of service</tos> before they get access. See the provider’s <pp>privacy policy</pp>.',
          {
            tos: (s: string) => (
              <ProviderTermsOfService
                termsOfService={activeTos.terms_of_service}
                termsOfServiceLink={activeTos.terms_of_service_link}
                label={s}
              />
            ),
            pp: (s: string) => (
              <ExternalLink
                url={offering.privacy_policy_link}
                label={s}
                iconless
              />
            ),
          },
          formatJsx,
        )}
      </p>
    );
  }

  if (hasTos) {
    return (
      <p className="text-center text-quinary text-sm mb-0">
        {translate(
          'Project members accept the provider’s <tos>terms of service</tos> before they get access.',
          {
            tos: (s: string) => (
              <ProviderTermsOfService
                termsOfService={activeTos.terms_of_service}
                termsOfServiceLink={activeTos.terms_of_service_link}
                label={s}
              />
            ),
          },
          formatJsx,
        )}
      </p>
    );
  }

  if (hasPrivacyPolicy) {
    return (
      <p className="text-center text-quinary text-sm mb-0">
        {translate(
          'See the provider’s <pp>privacy policy</pp>.',
          {
            pp: (s: string) => (
              <ExternalLink
                url={offering.privacy_policy_link}
                label={s}
                iconless
              />
            ),
          },
          formatJsx,
        )}
      </p>
    );
  }

  return null;
};
