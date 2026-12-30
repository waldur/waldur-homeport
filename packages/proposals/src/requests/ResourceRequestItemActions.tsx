import { PencilSimpleIcon } from '@phosphor-icons/react';
import { FC, useCallback } from 'react';
import { formatJsxTemplate, translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  proposalProposalsResourcesDestroy,
  RequestedResource,
} from 'waldur-js-client';
import { useManagedMutation } from 'waldur-shell';
import { ActionsDropdown } from 'waldur-table';
import { MenuActionItem, RemovalMenuItem, useModal } from 'waldur-ui';

import { RequestChangeProps } from './applicantChange';
import { ProposalResource } from './types';

interface ItemActionProps {
  row: ProposalResource;
  proposal: Proposal;
  refetch(): void;
}

const EditResourceRequestAction: FC<
  ItemActionProps & Omit<RequestChangeProps, 'changeNote'>
> = ({ row, proposal, refetch, FormDialog, confirmChange }) => {
  const { openDialog } = useModal();
  const openEditResourceDialog = useCallback(async () => {
    const confirmed =
      !confirmChange ||
      (await confirmChange(
        translate('Change the {name} resource request.', {
          name: row.requested_offering.offering_name,
        }),
      ));
    if (!confirmed) return;
    openDialog(FormDialog, {
      resolve: {
        resourceRequest: row as unknown as RequestedResource,
        proposal,
        refetch,
      },
      size: 'lg',
    });
  }, [confirmChange, openDialog, FormDialog, row, proposal, refetch]);
  return (
    <MenuActionItem
      action={openEditResourceDialog}
      label={translate('Edit')}
      iconNode={<PencilSimpleIcon weight="bold" />}
    />
  );
};

const RemoveResourceRequestAction: FC<
  ItemActionProps & Pick<RequestChangeProps, 'changeNote'>
> = ({ row, proposal, refetch, changeNote }) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProposalsResourcesDestroy({
        path: { uuid: proposal.uuid, obj_uuid: row.uuid },
      }),
    confirmation: {
      title: translate('Removing resource request'),
      body: (
        <>
          {translate(
            'Are you sure you want to remove the {name} resource request?',
            {
              name: <b>{row.requested_offering.offering_name}</b>,
            },
            formatJsxTemplate,
          )}
          {changeNote && <p className="mt-1.5 mb-0">{changeNote}</p>}
        </>
      ),
    },
    successMessage: translate('Resource request has been deleted.'),
    errorMessage: translate('Unable to delete resource request.'),
    refetch,
  });

  return (
    <RemovalMenuItem
      action={() => mutate()}
      label={translate('Remove')}
      disabled={isPending}
    />
  );
};

/** Editing and removing a requested resource, in its row's menu. */
export const ResourceRequestItemActions: FC<
  ItemActionProps & RequestChangeProps
> = ({ row, proposal, refetch, FormDialog, confirmChange, changeNote }) => (
  <ActionsDropdown row={row} refetch={refetch}>
    <EditResourceRequestAction
      row={row}
      proposal={proposal}
      refetch={refetch}
      FormDialog={FormDialog}
      confirmChange={confirmChange}
    />
    <RemoveResourceRequestAction
      row={row}
      proposal={proposal}
      refetch={refetch}
      changeNote={changeNote}
    />
  </ActionsDropdown>
);
