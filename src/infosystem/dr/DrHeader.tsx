import {
  ArchiveIcon,
  DownloadSimpleIcon,
  FileHtmlIcon,
  SealCheckIcon,
  ShareNetworkIcon,
} from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FC } from 'react';
import {
  DrPolicy,
  Infosystem,
  infosystemDrOperationsList,
  infosystemDrPackagesCount,
  infosystemsDrOperation,
} from 'waldur-js-client';

import { Badge, BaseButton } from 'waldur-ui';

import { fetchResultCount } from '@/core/api';
import { formatRelative } from '@/core/dateUtils';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { ActionItem } from '@/resource/actions/ActionItem';
import { ActionsMenu } from '@/table/ActionsDropdown';

import { ACTIVE_STATES, DR_QUERY_KEY } from './labels';
import { POLL_INTERVAL } from './progress';
import { ProtectionStatusBadge } from './protection';
import { useDrPolicy } from './queries';
import { getVerdictLabel, useDownloadValidationsCsv } from './validation';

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

/** "Last validation passed · 2 days ago", red when it did not pass. */
const LastValidationBadge: FC<{ policy: DrPolicy }> = ({ policy }) => {
  const last = policy.last_validation;
  if (!last) {
    return (
      <Badge variant="neutral" data-testid="dr-last-validation">
        {translate('Not validated yet')}
      </Badge>
    );
  }
  const text = [
    translate('Last validation {verdict}', {
      verdict: getVerdictLabel(last.verdict).toLowerCase(),
    }),
    last.finished_at && formatRelative(last.finished_at),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Badge
      variant={last.verdict === 'passed' ? 'success' : 'danger'}
      data-testid="dr-last-validation"
      data-state={last.verdict}
    >
      {text}
    </Badge>
  );
};

/** Whether an operation of the infosystem is still going, followed. */
const useActiveOperation = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'active', infosystemUuid],
    queryFn: () =>
      infosystemDrOperationsList({
        query: {
          infosystem_uuid: infosystemUuid,
          state: ACTIVE_STATES as any,
          page_size: 1,
        },
      }).then((response) => response.data.length > 0),
    refetchInterval: (query) => (query.state.data ? POLL_INTERVAL : false),
  });

const usePackageCount = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'packages-count', infosystemUuid],
    queryFn: () =>
      infosystemDrPackagesCount({
        query: { infosystem_uuid: infosystemUuid },
      }).then(fetchResultCount),
  });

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
      : !packages.data
        ? translate('There is no package to validate yet: back up first.')
        : undefined);

  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-2"
      data-testid="dr-header"
    >
      <ProtectionStatusBadge policy={data} withRpo={false} />
      {data.rpo && (
        <Badge variant="neutral">
          {translate('RPO {rpo}', { rpo: data.rpo })}
        </Badge>
      )}
      {data.rto && (
        <Badge variant="neutral">
          {translate('RTO {rto}', { rto: data.rto })}
        </Badge>
      )}
      <LastValidationBadge policy={data} />
      <span className="ms-auto inline-flex flex-wrap items-center gap-2">
        {canRequest && (
          <>
            <BaseButton
              variant="secondary"
              label={translate('Validate now')}
              iconNode={<SealCheckIcon weight="bold" />}
              onClick={() => validate.mutate()}
              pending={validate.isPending}
              disabled={Boolean(validateReason)}
              disabledReason={validateReason}
            />
            <BaseButton
              variant="primary"
              label={translate('Back up now')}
              iconNode={<ArchiveIcon weight="bold" />}
              onClick={() => backup.mutate()}
              pending={backup.isPending}
              disabled={Boolean(backupReason)}
              disabledReason={backupReason}
            />
          </>
        )}
        <ActionsMenu label={translate('Actions')} toggle="labeled">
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
              openDialog(ValidationReportDialog, { resolve: { infosystem } })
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
