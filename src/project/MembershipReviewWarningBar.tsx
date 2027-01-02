import { useQuery } from '@tanstack/react-query';
import { useCurrentStateAndParams } from '@uirouter/react';
import { FC } from 'react';
import { projectPermissionsReviewsList } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { LayoutWarningBar } from '@/navigation/LayoutWarningBar';
import { useProject, useUser } from '@/workspace/hooks';

const PendingMembershipReviewDialog = lazyComponent(() =>
  import('@/core/PendingMembershipReviewDialog').then((module) => ({
    default: module.PendingMembershipReviewDialog,
  })),
);

export const MembershipReviewWarningBar: FC = () => {
  const project = useProject();
  const user = useUser();
  const { openDialog } = useModal();
  const { state } = useCurrentStateAndParams();

  const isProjectPage =
    state?.name?.startsWith('project.') || state?.name?.startsWith('project-');
  // The backend decides who is asked, as for the pop-up and Pending tasks.
  const { data: review } = useQuery({
    queryKey: ['MembershipReviewWarningBar', project?.uuid, user?.uuid],
    queryFn: () =>
      projectPermissionsReviewsList({
        query: {
          project_uuid: project.uuid,
          is_pending: true,
          assigned_to_me: true,
        },
      }).then((response) => response.data[0] ?? null),
    enabled: Boolean(project && user),
  });

  if (!isProjectPage || !review) {
    return null;
  }

  const isOverdue = review.is_overdue;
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
