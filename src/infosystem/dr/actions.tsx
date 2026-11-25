import {
  ArchiveIcon,
  FileHtmlIcon,
  SealCheckIcon,
  ShareNetworkIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC } from 'react';
import { Infosystem, infosystemsDrOperation } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';

import { DR_QUERY_KEY } from './labels';
import { useActiveOperation, useDrPolicy, usePackageCount } from './queries';

const StatusLinksDialog = lazyComponent(() =>
  import('./share').then((module) => ({
    default: module.StatusLinksDialog,
  })),
);

const ValidationReportDialog = lazyComponent(() =>
  import('./share').then((module) => ({
    default: module.ValidationReportDialog,
  })),
);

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

/** Starts a backup: the Operations table's own action. */
export const BackUpNowButton: FC<{ infosystem: Infosystem }> = ({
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
    <BaseButton
      variant="primary"
      label={translate('Back up now')}
      iconNode={<ArchiveIcon weight="bold" />}
      onClick={() => backup.mutate()}
      pending={backup.isPending}
      disabled={Boolean(reason)}
      disabledReason={reason}
    />
  );
};

/** Starts a validation of the newest package. */
export const ValidateNowButton: FC<{ infosystem: Infosystem }> = ({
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
    <BaseButton
      variant="primary"
      label={translate('Validate now')}
      iconNode={<SealCheckIcon weight="bold" />}
      onClick={() => validate.mutate()}
      pending={validate.isPending}
      disabled={Boolean(reason)}
      disabledReason={reason}
    />
  );
};

/** The links that share the DR status outside the portal. */
export const ShareStatusButton: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const { openDialog } = useModal();
  return (
    <BaseButton
      variant="secondary"
      label={translate('Share status')}
      iconNode={<ShareNetworkIcon weight="bold" />}
      onClick={() =>
        openDialog(StatusLinksDialog, { resolve: { infosystem }, size: 'lg' })
      }
    />
  );
};

/** The signed validation report of a period. */
export const ValidationReportButton: FC<{ infosystem: Infosystem }> = ({
  infosystem,
}) => {
  const { openDialog } = useModal();
  return (
    <BaseButton
      variant="secondary"
      label={translate('Validation report')}
      iconNode={<FileHtmlIcon weight="bold" />}
      onClick={() =>
        openDialog(ValidationReportDialog, {
          resolve: { infosystem },
          size: 'xl',
        })
      }
    />
  );
};
