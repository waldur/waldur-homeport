import { Resource } from 'waldur-js-client';

import { PropertyItem } from 'waldur-ui';

import { getReleaseLabel, getReleaseOf } from '@/marketplace/releases/utils';

/** The release the resource runs, for an offering that publishes releases. */
export const ReleaseVersionField = ({ resource }: { resource: Resource }) => {
  const settings = resource.offering_release_settings;
  const release = getReleaseOf(resource.options);
  if (!settings?.enabled || !release) {
    return null;
  }
  return (
    <PropertyItem
      label={getReleaseLabel({ release_label: settings.label })}
      value={release}
    />
  );
};
