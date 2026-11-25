import {
  ArchiveIcon,
  DownloadSimpleIcon,
  FileHtmlIcon,
  SealCheckIcon,
  ShareNetworkIcon,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { FC } from 'react';
import { Infosystem, infosystemsDrOperation } from 'waldur-js-client';

import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsMenu } from '@/table/ActionsDropdown';

import { DR_QUERY_KEY } from './labels';
import { useActiveOperation, useDrPolicy, usePackageCount } from './queries';
import { useDownloadValidationsCsv } from './validation';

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

/**
 * Above the DR tabs: the objectives, how fresh the newest backup is, how
 * the last validation went, and the buttons that start a validation or a
 * backup. Sharing the status and the validation report sit in its Actions
 * menu.
 */
export const DrHeader: FC<{
  infosystem: Infosystem;
  canRequest: boolean;
  canShare: boolean;
}> = ({ infosystem, canRequest, canShare }) => {
  const { openDialog } = useModal();
  const policy = useDrPolicy(infosystem);
  const active = useActiveOperation(infosystem.uuid);
  const packages = usePackageCount(infosystem.uuid);
  const backup = useRequestOperation(infosystem, 'backup');
  const validate = useRequestOperation(infosystem, 'validate');
  const downloadCsv = useDownloadValidationsCsv(infosystem);
  const data = policy.data;
  if (!data?.created) return null;

  const busy = active.data
    ? translate('An operation is still going: wait for it, or abort it.')
    : undefined;
  const backupReason =
    busy ||
    (!data.store
      ? translate('Save a policy with a package store first.')
      : undefined);
  const validateReason =
    busy ||
    (data.executor !== 'agent'
      ? translate(
          'The built-in executor cannot validate packages yet: choose the agent.',
        )
      : packages.data === 0
        ? translate('There is no package to validate yet: back up first.')
        : undefined);

  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-2"
      data-testid="dr-header"
    >
      <span className="ms-auto inline-flex flex-wrap items-center gap-2">
        <ActionsMenu label={translate('Actions')} toggle="labeled">
          {canRequest && (
            <>
              <ActionItem
                title={translate('Back up now')}
                iconNode={<ArchiveIcon weight="bold" />}
                action={() => backup.mutate()}
                disabled={Boolean(backupReason) || backup.isPending}
                tooltip={backupReason}
              />
              <ActionItem
                title={translate('Validate now')}
                iconNode={<SealCheckIcon weight="bold" />}
                action={() => validate.mutate()}
                disabled={Boolean(validateReason) || validate.isPending}
                tooltip={validateReason}
              />
            </>
          )}
          {canShare && (
            <ActionItem
              title={translate('Share status')}
              iconNode={<ShareNetworkIcon weight="bold" />}
              action={() =>
                openDialog(StatusLinksDialog, {
                  resolve: { infosystem },
                  size: 'lg',
                })
              }
            />
          )}
          <ActionItem
            title={translate('Validation report')}
            iconNode={<FileHtmlIcon weight="bold" />}
            action={() =>
              openDialog(ValidationReportDialog, {
                resolve: { infosystem },
                size: 'xl',
              })
            }
          />
          <ActionItem
            title={translate('Export validation history (CSV)')}
            iconNode={<DownloadSimpleIcon weight="bold" />}
            action={downloadCsv}
          />
        </ActionsMenu>
      </span>
    </div>
  );
};
