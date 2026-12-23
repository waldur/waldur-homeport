import { LinkSimpleIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ReviewerProfile,
  reviewerProfilesConnectOrcidRetrieve,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { BaseButton } from 'waldur-ui';

import { rememberOrcidReturn } from './orcidReturn';

interface ConnectOrcidActionProps {
  profile: ReviewerProfile;
}

export const ConnectOrcidAction: FC<ConnectOrcidActionProps> = ({
  profile,
}) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: async () => {
      const result = await reviewerProfilesConnectOrcidRetrieve({
        path: { uuid: profile.uuid },
      });
      const authUrl = result.data.authorization_url;
      if (authUrl) {
        rememberOrcidReturn();
        window.location.href = authUrl;
      }
    },
    errorMessage: translate('Unable to connect ORCID.'),
  });

  return (
    <BaseButton
      variant="secondary"
      iconNode={<LinkSimpleIcon weight="bold" />}
      onClick={() => mutate()}
      pending={isPending}
      label={translate('Connect ORCID')}
    />
  );
};
