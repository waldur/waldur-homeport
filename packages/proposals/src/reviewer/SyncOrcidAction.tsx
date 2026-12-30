import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { ReviewerProfile, reviewerProfilesSyncOrcid } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { BaseButton } from 'waldur-ui';

import { reviewerListKey } from './reviewerLists';

interface SyncOrcidActionProps {
  profile: ReviewerProfile;
  refetch?: () => void;
}

export const SyncOrcidAction: FC<SyncOrcidActionProps> = ({
  profile,
  refetch,
}) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      reviewerProfilesSyncOrcid({
        path: { uuid: profile.uuid },
      }),
    successMessage: translate('ORCID data synchronized successfully.'),
    errorMessage: translate('Unable to sync ORCID data.'),
    refetch,
    invalidateQueries: [
      { queryKey: reviewerListKey('affiliations') },
      { queryKey: reviewerListKey('expertise') },
      { queryKey: reviewerListKey('publications') },
    ],
  });

  return (
    <BaseButton
      variant="tertiary"
      iconNode={<ArrowsClockwiseIcon weight="bold" />}
      onClick={() => mutate()}
      pending={isPending}
      label={translate('Sync ORCID')}
    />
  );
};
