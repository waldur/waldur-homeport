import {
  ArchiveIcon,
  ArrowCounterClockwiseIcon,
  PencilIcon,
} from '@phosphor-icons/react';
import {
  marketplaceOfferingReleasesDestroy,
  marketplaceOfferingReleasesPartialUpdate,
  OfferingRelease,
} from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { RemovalActionItem } from '@/resource/actions/RemovalActionItem';
import { ActionsDropdown } from '@/table/ActionsDropdown';

const ReleaseFormDialog = lazyComponent(() =>
  import('./ReleaseFormDialog').then((module) => ({
    default: module.ReleaseFormDialog,
  })),
);

interface ReleaseActionProps {
  row: OfferingRelease;
  refetch(): void;
}

const ReleaseEditAction = ({ row, refetch }: ReleaseActionProps) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Edit')}
      action={() =>
        openDialog(ReleaseFormDialog, {
          resolve: { offering: { url: row.offering }, release: row, refetch },
          size: 'lg',
        })
      }
      iconNode={<PencilIcon weight="bold" />}
    />
  );
};

const ReleaseStatusAction = ({ row, refetch }: ReleaseActionProps) => {
  const deprecated = row.status === 'deprecated';
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      marketplaceOfferingReleasesPartialUpdate({
        path: { uuid: row.uuid },
        body: { status: deprecated ? 'available' : 'deprecated' },
      }),
    successMessage: deprecated
      ? translate('Release {version} is available again.', {
          version: row.version,
        })
      : translate('Release {version} has been deprecated.', {
          version: row.version,
        }),
    errorMessage: translate('Unable to update release.'),
    refetch,
    closeModal: false,
  });
  return (
    <ActionItem
      title={deprecated ? translate('Make available') : translate('Deprecate')}
      action={() => mutate()}
      disabled={isPending}
      iconNode={
        deprecated ? (
          <ArrowCounterClockwiseIcon weight="bold" />
        ) : (
          <ArchiveIcon weight="bold" />
        )
      }
    />
  );
};

const ReleaseDeleteAction = ({ row, refetch }: ReleaseActionProps) => {
  // The server refuses (409) to delete a release a resource or an order
  // names; its message says which, and is shown as is.
  const { mutate, isPending } = useManagedMutation<any, any, void>({
    mutationFn: () =>
      marketplaceOfferingReleasesDestroy({ path: { uuid: row.uuid } }),
    confirmation: {
      title: translate('Delete release'),
      body: translate(
        'You are going to delete release {version}. This action is irreversible.',
        { version: row.version },
      ),
      options: { forDeletion: true },
    },
    successMessage: translate('Release has been deleted.'),
    errorMessage: translate('Unable to delete release.'),
    refetch,
    closeModal: false,
  });
  return (
    <RemovalActionItem
      title={translate('Delete')}
      action={() => mutate()}
      disabled={isPending}
    />
  );
};

export const ReleaseRowActions = ({ row, refetch }: ReleaseActionProps) => (
  <ActionsDropdown
    row={row}
    refetch={refetch}
    actions={[ReleaseEditAction, ReleaseStatusAction, ReleaseDeleteAction]}
  />
);
