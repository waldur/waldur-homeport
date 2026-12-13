import {
  ExpertContract,
  proposalExpertContractsDestroy,
} from 'waldur-js-client';

import { EditModalButton } from '@/core/buttons';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { Call } from '@/proposals/types';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';

const ExpertContractFormDialog = lazyComponent(() =>
  import('./ExpertContractFormDialog').then((module) => ({
    default: module.ExpertContractFormDialog,
  })),
);

interface ExpertContractActionProps {
  row: ExpertContract;
  call: Call;
  refetch(): void;
}

export const ExpertContractEditAction = ({
  row,
  call,
  refetch,
}: ExpertContractActionProps) => (
  <EditModalButton
    dialog={ExpertContractFormDialog}
    row={row}
    buildResolve={(contract) => ({ call, contract, refetch })}
    size="md"
  />
);

export const ExpertContractDeleteAction = ({
  row,
  refetch,
}: ExpertContractActionProps) => {
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      proposalExpertContractsDestroy({ path: { uuid: row.uuid } }),
    refetch,
    confirmation: {
      title: translate('Delete expert contract'),
      body: translate(
        'Delete the contract of {expert} for {scope}? Roles already granted are kept, and listed as granted without a signed contract while the call requires one.',
        {
          expert: row.user_full_name || row.user_email,
          scope: row.round_name || translate('the whole call'),
        },
      ),
      options: { forDeletion: true },
    },
    successMessage: translate('The contract has been deleted.'),
    errorMessage: translate('Unable to delete the contract.'),
  });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={mutate}
      disabled={isPending}
    />
  );
};
