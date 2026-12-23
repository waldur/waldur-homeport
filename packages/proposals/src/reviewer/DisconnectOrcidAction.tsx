import { LinkBreakIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  ReviewerProfile,
  reviewerProfilesDisconnectOrcid,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { BaseButton } from 'waldur-ui';

interface DisconnectOrcidActionProps {
  profile: ReviewerProfile;
  refetch?: () => void;
}

export const DisconnectOrcidAction: FC<DisconnectOrcidActionProps> = ({
  profile,
  refetch,
}) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      reviewerProfilesDisconnectOrcid({
        path: { uuid: profile.uuid },
      }),
    successMessage: translate('ORCID disconnected successfully.'),
    errorMessage: translate('Unable to disconnect ORCID.'),
    refetch,
    confirmation: {
      title: translate('Disconnect ORCID'),
      body: translate('Are you sure you want to disconnect ORCID?'),
    },
  });

  return (
    <BaseButton
      variant="danger"
      iconNode={<LinkBreakIcon weight="bold" />}
      onClick={() => mutate()}
      pending={isPending}
      label={translate('Disconnect ORCID')}
    />
  );
};
