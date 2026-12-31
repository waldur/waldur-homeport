import { CheckIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { assignmentItemsAccept, MyAssignmentItem } from 'waldur-js-client';

import { AcceptAssignmentDialog } from 'waldur-proposals';
import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { useArchivedCallReason } from '@/proposals/archivedCall';

import { ASSIGNMENT_ANSWERED_QUERIES } from './assignmentQueries';

interface AcceptAssignmentActionProps {
  item: MyAssignmentItem;
  callUuid: string;
}

/**
 * Accepts at once, unless the call asks reviewers to declare having no
 * conflict of interest: then a dialog takes the declaration first.
 */
export const AcceptAssignmentAction: FC<AcceptAssignmentActionProps> = ({
  item,
  callUuid,
}) => {
  // No review is taken on for an archived call.
  const archived = useArchivedCallReason();
  const { openDialog } = useModal();
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      assignmentItemsAccept({
        path: { uuid: item.uuid },
      }),
    successMessage: translate('Assignment accepted.'),
    errorMessage: translate('Unable to accept.'),
    invalidateQueries: ASSIGNMENT_ANSWERED_QUERIES,
  });

  return (
    <BaseButton
      onClick={() =>
        item.coi_confirmation_required
          ? openDialog(AcceptAssignmentDialog, {
              resolve: {
                item,
                callUuid,
                invalidateQueries: ASSIGNMENT_ANSWERED_QUERIES,
              },
              size: 'lg',
            })
          : mutate()
      }
      label={translate('Accept')}
      iconNode={<CheckIcon weight="bold" />}
      variant="success"
      pending={isPending}
      disabled={Boolean(archived)}
      disabledReason={archived}
      size="sm"
    />
  );
};
