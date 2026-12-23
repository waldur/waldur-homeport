import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  CallProposalRole,
  proposalProtectedCallsProposalRolesDestroy,
} from 'waldur-js-client';
import type { ProtectedCall as Call } from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { MenuActionItem, useModal } from 'waldur-ui';

import { ProposalRoleFormDialog } from './ProposalRoleFormDialog';

interface ProposalRoleActionProps {
  row: CallProposalRole;
  call: Call;
  refetch(): void;
}

export const ProposalRoleEditAction = ({
  row,
  call,
  refetch,
}: ProposalRoleActionProps) => {
  const { openDialog } = useModal();
  const open = useCallback(
    () =>
      openDialog(ProposalRoleFormDialog, {
        resolve: { call, role: row, refetch },
        size: 'md',
      }),
    [openDialog, call, row, refetch],
  );
  return (
    <MenuActionItem
      label={translate('Edit')}
      action={open}
      iconNode={<PencilSimpleIcon weight="bold" />}
    />
  );
};

export const ProposalRoleDeleteAction = ({
  row,
  call,
  refetch,
}: ProposalRoleActionProps) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProtectedCallsProposalRolesDestroy({
        path: { uuid: call.uuid, obj_uuid: row.uuid },
      }),
    refetch,
    // Refused, it may be for a step changed elsewhere: show the steps as
    // they are now.
    onError: () => refetch(),
    confirmation: {
      title: translate('Delete evaluator role'),
      body: translate(
        'Delete the role {name}? A role that has been assigned on a proposal, or that a workflow step uses, cannot be deleted.',
        { name: row.name },
      ),
      options: { forDeletion: true },
    },
    successMessage: translate('The evaluator role has been deleted.'),
    errorMessage: translate('Unable to delete the evaluator role.'),
  });
  return (
    <MenuActionItem
      label={translate('Delete')}
      action={() => mutate()}
      disabled={isPending}
      iconNode={<TrashIcon weight="bold" />}
      iconColor="danger"
      className="text-danger"
    />
  );
};
