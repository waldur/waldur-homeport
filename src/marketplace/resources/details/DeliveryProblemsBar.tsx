import { FC } from 'react';
import { Resource } from 'waldur-js-client';

import { getDeliveryProblemLabel } from '@/administration/site-agents/deliveryHealth';
import { ANNOUNCEMENT_ICON } from '@/administration/utils';
import { AnnouncementBar } from '@/navigation/header/announcements/AnnouncementBar';

/**
 * What the resource's site agent did not carry out, for staff and support:
 * the backend serves the problems to them only, and null to everyone else.
 */
export const DeliveryProblemsBar: FC<{ resource: Resource }> = ({
  resource,
}) => {
  const problems = resource.delivery_problems;
  if (!problems?.length) {
    return null;
  }
  return (
    <>
      {problems.map((problem) => (
        <AnnouncementBar
          key={problem.problem}
          icon={ANNOUNCEMENT_ICON.warning.icon}
          variant={ANNOUNCEMENT_ICON.warning.variant}
          label={getDeliveryProblemLabel(problem.problem)}
          description={problem.reason}
          colored
        />
      ))}
    </>
  );
};
