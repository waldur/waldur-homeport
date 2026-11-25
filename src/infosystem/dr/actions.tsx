import {
  ArchiveIcon,
  FileCodeIcon,
  FileHtmlIcon,
  SealCheckIcon,
  ShareNetworkIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC, useCallback } from 'react';
import {
  DrOperation,
  Infosystem,
  infosystemsDrOperation,
} from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';

import { DR_QUERY_KEY } from './labels';
import { useActiveOperation, useDrPolicy, usePackageCount } from './queries';

const StatusLinksDialog = lazyComponent(() =>
  import('./share').then((module) => ({
    default: module.StatusLinksDialog,
  })),
);

const ManifestDialog = lazyComponent(() =>
  import('./manifest').then((module) => ({
    default: module.ManifestDialog,
  })),
);

const ValidationReportDialog = lazyComponent(() =>
  import('./share').then((module) => ({
    default: module.ValidationReportDialog,
  })),
);

const OperationDialog = lazyComponent(() =>
  import('./OperationDialog').then((module) => ({
    default: module.OperationDialog,
  })),
);

/**
 * Opens the details of an operation: its flow, gates, failure and what it
 * produced. Given only a uuid, as a deep link has it, the dialog loads it.
 */
export const useOpenOperation = () => {
  const { openDialog } = useModal();
  return useCallback(
    (operation: DrOperation | string) =>
      openDialog(OperationDialog, {
        resolve:
          typeof operation === 'string'
            ? { operationUuid: operation }
            : { operationUuid: operation.uuid, operation },
        size: 'xl',
      }),
    [openDialog],
  );
};

/** Starts a backup or a validation, and refreshes what shows them. */
const useRequestOperation = (
  infosystem: Infosystem,
  operation: 'backup' | 'validate',
) => {
  const queryClient = useQueryClient();
  return useManagedMutation<unknown, unknown, void>({
    mutationFn: () =>
      infosystemsDrOperation({
        path: { uuid: infosystem.uuid },
        body: { operation },
      }),
    successMessage:
      operation === 'backup'
        ? translate('The backup has been started.')
        : translate('The validation has been started.'),
    errorMessage:
      operation === 'backup'
        ? translate('Unable to start the backup.')
        : translate('Unable to start the validation.'),
    closeModal: false,
    refetch: () =>
      queryClient.invalidateQueries({
        queryKey: ['table', `InfosystemDrOperations-${infosystem.uuid}`],
      }),
    invalidateQueries: [{ queryKey: [DR_QUERY_KEY] }],
  });
};

/** Why an operation cannot start now, or nothing when it can. */
const useBusyReason = (infosystem: Infosystem) =>
  useActiveOperation(infosystem.uuid).data
    ? translate('An operation is still going: wait for it, or abort it.')
    : undefined;

/** Starts a backup: an item of the Operations table's Actions. */
export const BackUpNowAction: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const policy = useDrPolicy(infosystem);
  const busy = useBusyReason(infosystem);
  const backup = useRequestOperation(infosystem, 'backup');
  const data = policy.data;
  const reason = !data?.created
    ? translate('Set up protection first.')
    : busy ||
      (!data.store
        ? translate('Save a policy with a package store first.')
        : undefined);
  return (
    <ActionItem
      title={translate('Back up now')}
      iconNode={<ArchiveIcon weight="bold" />}
      action={() => backup.mutate()}
      disabled={Boolean(reason) || backup.isPending}
      tooltip={reason}
    />
  );
};

/** Starts a validation of the newest package. */
export const ValidateNowAction: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const policy = useDrPolicy(infosystem);
  const busy = useBusyReason(infosystem);
  const packages = usePackageCount(infosystem.uuid);
  const validate = useRequestOperation(infosystem, 'validate');
  const data = policy.data;
  const reason = !data?.created
    ? translate('Set up protection first.')
    : busy ||
      (data.executor !== 'agent'
        ? translate(
            'The built-in executor cannot validate packages yet: choose the agent.',
          )
        : packages.data === 0
          ? translate('There is no package to validate yet: back up first.')
          : undefined);
  return (
    <ActionItem
      title={translate('Validate now')}
      iconNode={<SealCheckIcon weight="bold" />}
      action={() => validate.mutate()}
      disabled={Boolean(reason) || validate.isPending}
      tooltip={reason}
    />
  );
};

/** The links that share the DR status outside the portal. */
export const ShareStatusAction: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Share status')}
      iconNode={<ShareNetworkIcon weight="bold" />}
      action={() =>
        openDialog(StatusLinksDialog, { resolve: { infosystem }, size: 'lg' })
      }
    />
  );
};

/** The signed validation report of a period. */
export const ValidationReportAction: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('DR validation report')}
      iconNode={<FileHtmlIcon weight="bold" />}
      action={() =>
        openDialog(ValidationReportDialog, {
          resolve: { infosystem },
          size: 'xl',
        })
      }
    />
  );
};

/** What a backup would freeze now, as the DRIM manifest. */
export const ShowManifestAction: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const { openDialog } = useModal();
  return (
    <ActionItem
      title={translate('Show DRIM manifest')}
      iconNode={<FileCodeIcon weight="bold" />}
      action={() =>
        openDialog(ManifestDialog, { resolve: { infosystem }, size: 'xl' })
      }
    />
  );
};
