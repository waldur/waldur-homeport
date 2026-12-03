import { ComponentProps } from 'react';

import { ScienceDomainGroup as SharedScienceDomainGroup } from 'waldur-projects';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';

type ScienceDomainGroupProps = Omit<
  ComponentProps<typeof SharedScienceDomainGroup>,
  'shown'
> & {
  // Shows the selector whatever the project.science_domain feature says, for
  // a caller that has decided that itself: the proposal form, through
  // getFieldStates, shows a science domain its call requires.
  alwaysShown?: boolean;
};

/** waldur-projects' science domain selector, shown as the portal's feature
 * flags say. */
export const ScienceDomainGroup = ({
  alwaysShown = false,
  ...props
}: ScienceDomainGroupProps = {}) => (
  <SharedScienceDomainGroup
    {...props}
    shown={alwaysShown || isFeatureVisible(ProjectFeatures.science_domain)}
  />
);
