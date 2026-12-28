import { useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC } from 'react';
import { projectPermissionsReviewsList } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { CustomerFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { LayoutWarningBar } from '@/navigation/LayoutWarningBar';
import { PermissionEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import { useProject, useUser } from '@/workspace/hooks';

const PendingMembershipReviewDialog = lazyComponent(() =>
  import('@/core/PendingMembershipReviewDialog').then((module) => ({
    default: module.PendingMembershipReviewDialog,
  })),
);

/** A review still pending a month after it opened is overdue. */
const OVERDUE_AFTER_DAYS = 30;

export const isReviewOverdue = (created: string) =>
  (Date.now() - new Date(created).getTime()) / 86400000 > OVERDUE_AFTER_DAYS;

export const MembershipReviewWarningBar: FC = () => {
  const project = useProject();
  const user = useUser();
  const { openDialog } = useModal();
  const { state } = useCurrentStateAndParams();

  const isProjectPage =
    state?.name?.startsWith('project.') || state?.name?.startsWith('project-');
  // The reviewers ReviewCheck opens the review for.
  const isReviewer =
    Boolean(project && user) &&
    !user.is_staff &&
    isFeatureVisible(CustomerFeatures.show_permission_reviews) &&
    hasPermission(user, {
      permission: PermissionEnum.REVIEW_PROJECT_MEMBERSHIP,
      projectId: project.uuid,
    });

  const { data: review } = useQuery({
    queryKey: ['MembershipReviewWarningBar', project?.uuid],
    queryFn: () =>
      projectPermissionsReviewsList({
        query: { project_uuid: project.uuid, is_pending: true },
      }).then((response) => response.data[0] ?? null),
    enabled: isReviewer,
  });

  if (!isProjectPage || !isReviewer || !review) {
    return null;
  }

  const isOverdue = isReviewOverdue(review.created);
  const openReview = () =>
    openDialog(PendingMembershipReviewDialog, {
      resolve: { reviewId: review.uuid, scope: 'project' },
      size: 'xl',
    });

  return (
    <LayoutWarningBar
      variant={isOverdue ? 'danger' : 'warning'}
      title={
        isOverdue
          ? `${translate('Membership review overdue')}:`
          : `${translate('Membership review due')}:`
      }
      actions={
        <BaseButton
          onClick={openReview}
          label={translate('Review members')}
          variant="tertiary"
          size="sm"
        />
      }
    >
      {isOverdue
        ? translate(
            'Open since {date}. The organization’s owners can see that it is overdue.',
            { date: formatDate(review.created) },
          )
        : translate(
            'Confirm who still belongs to this project and remove anyone who has left.',
          )}
    </LayoutWarningBar>
  );
};
