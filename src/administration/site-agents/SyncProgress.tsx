import { FC } from 'react';
import {
  OfferingDeliveryHealth,
  ResourceSyncProgress,
  ResourceSyncProgressStatusEnum,
} from 'waldur-js-client';

import { Badge, Progress, PropertyItem, PropertyList } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { renderFieldOrDash } from '@/table/utils';

const getStatus = (status: ResourceSyncProgressStatusEnum) =>
  ({
    up_to_date: {
      label: translate('Up to date'),
      variant: 'success' as const,
      hint: translate(
        'Every resource was synced or created within the last two hours.',
      ),
    },
    behind: {
      label: translate('Behind'),
      variant: 'info' as const,
      hint: translate('Some resources had no sync for over two hours.'),
    },
    stalled: {
      label: translate('Stalled'),
      variant: 'warning' as const,
      hint: translate(
        'The site agent has synced none of the resources it was asked about for over two hours. Check its log, its connection, and that their accounts exist on the backend.',
      ),
    },
    not_served: {
      label: translate('Not served'),
      variant: 'neutral' as const,
      hint: translate(
        'Waldur reaches no site agent of this offering that syncs resources on request.',
      ),
    },
  })[status];

/** The table cell: how many resources are in sync, and whether it moves. */
export const SyncProgressCell: FC<{ sync?: ResourceSyncProgress }> = ({
  sync,
}) => {
  // A backend older than this page does not send it.
  if (!sync) {
    return <>{renderFieldOrDash(null)}</>;
  }
  const status = getStatus(sync.status);
  // A backend newer than this page may send a status it does not know.
  if (!status) {
    return <>{renderFieldOrDash(null)}</>;
  }
  return (
    <div className="flex flex-col gap-1.5 min-w-40">
      <div className="flex items-center gap-2 whitespace-nowrap">
        <Badge variant={status.variant} tooltip={status.hint}>
          {status.label}
        </Badge>
        {sync.status !== 'not_served' && sync.total ? (
          <span className="text-tertiary">
            {translate('{synced} of {total}', {
              synced: sync.synced,
              total: sync.total,
            })}
          </span>
        ) : null}
      </div>
      {sync.status !== 'not_served' && sync.total ? (
        <Progress
          size="sm"
          value={sync.synced}
          max={sync.total}
          variant={sync.status === 'stalled' ? 'warning' : undefined}
          label={translate('Resources in sync')}
        />
      ) : null}
    </div>
  );
};

/** The expanded row: the numbers behind the progress. */
export const SyncProgressDetails: FC<{ row: OfferingDeliveryHealth }> = ({
  row: { sync },
}) => {
  if (!sync || sync.status === 'not_served') {
    return null;
  }
  return (
    <PropertyList
      variant="summary"
      termWidth="md"
      className="grid gap-x-10 mb-5 md:grid-cols-2"
    >
      <PropertyItem
        label={translate('Resources in sync')}
        value={translate('{synced} of {total}', {
          synced: sync.synced,
          total: sync.total,
        })}
      />
      <PropertyItem
        label={translate('Synced in the last hour')}
        value={sync.synced_last_hour}
      />
      <PropertyItem
        label={translate('Asked, not confirmed')}
        value={sync.unconfirmed}
      />
      <PropertyItem label={translate('To be asked next')} value={sync.due} />
      <PropertyItem
        label={translate('Last request')}
        value={
          sync.last_requested_at
            ? formatDateTime(sync.last_requested_at)
            : translate('None yet')
        }
      />
      <PropertyItem
        label={translate('Last sync')}
        value={
          sync.last_synced_at
            ? formatDateTime(sync.last_synced_at)
            : translate('None yet')
        }
      />
    </PropertyList>
  );
};
