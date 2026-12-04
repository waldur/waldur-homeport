import { FC } from 'react';
import { Offering, Resource } from 'waldur-js-client';

import { S3Browser } from 'waldur-s3-browser';

import { FilteredEventsButton } from '@/events/FilteredEventsButton';
import { translate } from '@/i18n';
import { useUser } from '@/workspace/hooks';

/**
 * The resource page's Buckets tab: waldur-s3-browser's browser, with the
 * portal's event log for the buckets' activity.
 */
export const S3BucketsTab: FC<{ resource: Resource; offering?: Offering }> = ({
  resource,
  offering,
}) => {
  const user = useUser();
  return (
    <S3Browser
      resource={resource}
      offering={offering}
      userUuid={user?.uuid}
      renderActivityAction={(filter) => (
        <FilteredEventsButton
          filter={filter}
          title={translate('Bucket activity')}
          asDropdownItem
        />
      )}
    />
  );
};
