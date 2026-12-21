import { CrownIcon } from '@phosphor-icons/react';
import {
  CallPanel,
  proposalProtectedCallsPanelsDestroy,
} from 'waldur-js-client';

import { EditModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';

import { Call } from '../../types';

const CallPanelFormDialog = lazyComponent(() =>
  import('./CallPanelFormDialog').then((module) => ({
    default: module.CallPanelFormDialog,
  })),
);

const SetRoundChairDialog = lazyComponent(() =>
  import('./SetRoundChairDialog').then((module) => ({
    default: module.SetRoundChairDialog,
  })),
);

interface CallPanelActionProps {
  row: CallPanel;
  call: Call;
  refetch(): void;
}

export const CallPanelEditAction = ({
  row,
  call,
  refetch,
}: CallPanelActionProps) => (
  <EditModalButton
    dialog={CallPanelFormDialog}
    row={row}
    buildResolve={(panel) => ({ call, panel, refetch })}
    size="lg"
  />
);

/** On a call whose team is per round: who chairs the panel in a round. */
export const CallPanelRoundChairAction = ({
  row,
  call,
  refetch,
}: CallPanelActionProps) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Set chair for a round')}
      iconNode={<CrownIcon weight="bold" />}
      action={() =>
        openDialog(SetRoundChairDialog, {
          resolve: { call, panel: row, refetch },
          size: 'lg',
        })
      }
      disabled={!row.member_details.length}
      tooltip={
        row.member_details.length
          ? undefined
          : translate(
              'Add members to the panel first: its chair is one of them.',
            )
      }
    />
  );
};

export const CallPanelDeleteAction = ({
  row,
  call,
  refetch,
}: CallPanelActionProps) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalProtectedCallsPanelsDestroy({
        path: { uuid: call.uuid, obj_uuid: row.uuid },
      }),
    refetch,
    confirmation: {
      title: translate('Delete panel'),
      body: translate(
        'Delete the panel {name}? A panel proposals are routed to cannot be deleted.',
        { name: row.name },
      ),
      options: { forDeletion: true },
    },
    successMessage: translate('The panel has been deleted.'),
    errorMessage: translate('Unable to delete the panel.'),
  });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={mutate}
      disabled={isPending || row.proposals_count > 0}
      tooltip={
        row.proposals_count > 0
          ? translate('Proposals are routed to this panel.')
          : undefined
      }
    />
  );
};
