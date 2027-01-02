import { FunctionComponent } from 'react';
import {
  customerPermissionsReviewsClose,
  projectPermissionsReviewsClose,
  projectPermissionsReviewsRetrieve,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { CustomerUsersList } from '@/customer/team/CustomerUsersList';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { getMembershipReviewColumns } from '@/project/team/membershipReviewColumns';
import { ProjectUsersList } from '@/project/team/ProjectUsersList';
import { useNotify } from '@/store/notify';
import { useProject } from '@/workspace/hooks';

interface PendingMembershipReviewDialogProps {
  resolve: { reviewId: string; scope: 'customer' | 'project' };
}

export const PendingMembershipReviewDialog: FunctionComponent<
  PendingMembershipReviewDialogProps
> = ({ resolve: { reviewId, scope } }) => {
  const project = useProject();
  const { showSuccess, showInfo } = useNotify();

  const closeReviewMutation = useManagedMutation<any, any, void>({
    mutationFn: async () => {
      if (scope === 'customer') {
        return customerPermissionsReviewsClose({ path: { uuid: reviewId } });
      }
      // A co-manager may have completed it while this was open.
      const { data: review } = await projectPermissionsReviewsRetrieve({
        path: { uuid: reviewId },
      });
      if (!review.is_pending) {
        return { completedBy: review.reviewer_full_name };
      }
      return projectPermissionsReviewsClose({ path: { uuid: reviewId } });
    },
    onSuccess: (result) =>
      result?.completedBy
        ? showInfo(
            translate('{name} has already completed this review.', {
              name: result.completedBy,
            }),
          )
        : showSuccess(translate('Membership review has been completed.')),
    errorMessage: translate('Unable to complete review.'),
    invalidateQueries: [
      { queryKey: ['MembershipReviewWarningBar'] },
      { queryKey: ['ConfirmationDrawerToggle'] },
    ],
  });

  const title = translate('Membership review');

  return (
    <ModalDialog
      title={title}
      footer={
        <>
          <CloseDialogButton label={translate('Remind me later')} />
          <BaseButton
            pending={closeReviewMutation.isPending}
            onClick={() => closeReviewMutation.mutate()}
            label={translate('Complete review')}
            variant="primary"
            size="lg"
          />
        </>
      }
    >
      {scope === 'customer' ? (
        <CustomerUsersList />
      ) : (
        <ProjectUsersList
          project={project}
          hideTabs
          hideExpiration
          inDialog
          extraColumns={getMembershipReviewColumns()}
        />
      )}
    </ModalDialog>
  );
};
