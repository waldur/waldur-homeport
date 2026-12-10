import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  PublicOfferingDetails,
  marketplaceOfferingUsersList,
} from 'waldur-js-client';

import { MINUTE } from '@/core/constants';
import { translate } from '@/i18n';
import { useUser } from '@/workspace/hooks';

import { ResourceWarningBar } from './ResourceWarningBar';
import { ServiceProviderCommentText } from './ServiceProviderCommentText';

interface ServiceProviderCommentWarningBarProps {
  offering: PublicOfferingDetails;
}

export const ServiceProviderCommentWarningBar: FC<
  ServiceProviderCommentWarningBarProps
> = ({ offering }) => {
  const user = useUser();

  const { data: offeringUser, isLoading } = useQuery({
    queryKey: ['fetchOfferingUserForComment', user?.uuid, offering?.uuid],
    queryFn: () =>
      user?.uuid && offering?.uuid
        ? marketplaceOfferingUsersList({
            query: {
              user_uuid: user.uuid,
              offering_uuid: [offering.uuid],
              field: [
                'uuid',
                'service_provider_comment',
                'service_provider_comment_url',
              ],
            },
          }).then((response) => response.data[0] || null)
        : null,
    enabled: !!(user?.uuid && offering?.uuid),
    staleTime: 2 * MINUTE,
  });

  if (isLoading || !offeringUser || !offeringUser.service_provider_comment) {
    return null;
  }

  return (
    <ResourceWarningBar>
      <span>
        <strong>{translate('Service provider message')}:</strong>{' '}
        <ServiceProviderCommentText
          comment={offeringUser.service_provider_comment}
          commentUrl={offeringUser.service_provider_comment_url}
        />
      </span>
    </ResourceWarningBar>
  );
};
