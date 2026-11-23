import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { FC } from 'react';
import { Infosystem, infosystemsDestroy } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { EditAction } from '@/form/EditAction';
import { formatJsxTemplate, translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';

const InfosystemDiscoverDialog = lazyComponent(() =>
  import('./create/InfosystemDiscoverDialog').then((module) => ({
    default: module.InfosystemDiscoverDialog,
  })),
);

/**
 * Opens the wizard that adds components from the resources found: wide, and
 * kept open on a click outside, as it holds a lot of choices.
 */
export const useDiscoverComponents = () => {
  const { openDialog } = useModal();
  return (infosystem: Infosystem, refetch?: () => void) =>
    openDialog(InfosystemDiscoverDialog, {
      resolve: { infosystem, refetch },
      size: 'xl',
      backdrop: 'static',
    });
};

const InfosystemFormDialog = lazyComponent(() =>
  import('./InfosystemFormDialog').then((module) => ({
    default: module.InfosystemFormDialog,
  })),
);

interface ActionProps {
  row: Infosystem;
  refetch(): void;
}

export const InfosystemEditAction: FC<ActionProps> = ({ row, refetch }) => {
  const { openDialog } = useModal();
  return (
    <EditAction
      action={() =>
        openDialog(InfosystemFormDialog, {
          resolve: { row, refetch },
        })
      }
    />
  );
};

/** Opens the page that adds components from the resources found. */
export const InfosystemDiscoverAction: FC<ActionProps> = ({ row, refetch }) => {
  const discover = useDiscoverComponents();
  return (
    <ActionItem
      title={translate('Discover components')}
      iconNode={<MagnifyingGlassIcon weight="bold" />}
      action={() => discover(row, refetch)}
    />
  );
};

/** Deletes an infosystem after a confirmation naming what goes with it. */
export const useInfosystemDelete = (
  row: Infosystem,
  { refetch, onDeleted }: { refetch?(): void; onDeleted?(): void },
) =>
  useManagedMutation<unknown, unknown, void>({
    mutationFn: () => infosystemsDestroy({ path: { uuid: row.uuid } }),
    successMessage: translate('Infosystem has been deleted.'),
    errorMessage: translate('Unable to delete infosystem.'),
    // Gone after a delete: a page about it leaves instead of refetching it.
    refetch: onDeleted ? undefined : refetch,
    onSuccess: () => onDeleted?.(),
    confirmation: {
      title: translate('Confirmation'),
      body: translate(
        'Are you sure you want to delete the infosystem {name}? Its components and bindings are deleted with it; the resources stay.',
        { name: <strong>{row.name}</strong> },
        formatJsxTemplate,
      ),
      options: { forDeletion: true },
    },
  });

export const InfosystemDeleteAction: FC<
  ActionProps & { onDeleted?(): void }
> = ({ row, refetch, onDeleted }) => {
  const mutation = useInfosystemDelete(row, { refetch, onDeleted });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={() => mutation.mutate()}
      disabled={mutation.isPending}
    />
  );
};
