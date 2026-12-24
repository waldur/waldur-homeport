import { FunctionComponent } from 'react';
import {
  customerPermissionsReviewsClose,
  projectPermissionsReviewsClose,
} from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { CustomerUsersList } from '@/customer/team/CustomerUsersList';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { getMembershipReviewColumns } from '@/project/team/membershipReviewColumns';
import { ProjectUsersList } from '@/project/team/ProjectUsersList';
import { useProject } from '@/workspace/hooks';

interface PendingMembershipReviewDialogProps {
  resolve: { reviewId: string; scope: 'customer' | 'project' };
}

export const PendingMembershipReviewDialog: FunctionComponent<
  PendingMembershipReviewDialogProps
> = ({ resolve: { reviewId, scope } }) => {
  const project = useProject();

  const closeReviewMutation = useManagedMutation<any, any, void>({
    mutationFn: () => {
      if (scope === 'customer') {
        return customerPermissionsReviewsClose({ path: { uuid: reviewId } });
      } else if (scope === 'project') {
        return projectPermissionsReviewsClose({ path: { uuid: reviewId } });
      }
      return Promise.reject(new Error('Invalid scope'));
    },
    successMessage: translate('Membership review has been completed.'),
    errorMessage: translate('Unable to complete review.'),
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
