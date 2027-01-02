import { useMemo } from 'react';
import { Project } from 'waldur-js-client';

import { isFeatureVisible } from '@/features/connect';
import { InvitationsFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useUser } from '@/workspace/hooks';

export const useTeamTableTabs = (project: Project) => {
  const user = useUser();
  // Whoever may remove members reviews them, on the team or in the
  // organization, as the backend decides.
  const canReview = hasPermission(user, {
    permission: PermissionEnum.DELETE_PROJECT_PERMISSION,
    projectId: project?.uuid,
    customerId: project?.customer_uuid,
  });
  return useMemo(() => {
    if (!project) {
      return [];
    }
    return [
      project.kind !== 'course' && {
        key: 'users',
        title: translate('Active'),
        state: 'project-users',
      },
      project.kind !== 'course' && {
        key: 'project-invitations',
        title: translate('Invitations'),
        state: 'project-invitations',
      },
      canReview && {
        key: 'reviews',
        title: translate('Membership reviews'),
        state: 'project-permissions-reviews',
      },
      isFeatureVisible(InvitationsFeatures.show_service_accounts) && {
        key: 'project-service-accounts',
        title: translate('Service accounts'),
        state: 'project-service-accounts',
      },
      isFeatureVisible(InvitationsFeatures.show_course_accounts) &&
        project.kind === 'course' && {
          key: 'project-course-accounts',
          title: translate('Course accounts'),
          state: 'project-course-accounts',
        },
    ].filter(Boolean);
  }, [project, canReview]);
};
