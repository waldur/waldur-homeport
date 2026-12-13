import { FC, useMemo } from 'react';
import {
  marketplaceOfferingReleasesList,
  OfferingRelease,
} from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import {
  ReleaseStabilityBadge,
  ReleaseStatusBadge,
} from '@/marketplace/releases/ReleaseBadges';
import { ReleaseChangelog } from '@/marketplace/releases/ReleaseChangelog';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { OfferingEditPanelProps } from '../integration/types';

import { AddReleaseButton } from './AddReleaseButton';
import { ReleaseRowActions } from './ReleaseActions';
import { ReleaseSettingsCard } from './ReleaseSettingsCard';

const ReleaseExpandableRow = ({ row }: { row: OfferingRelease }) => (
  <div className="p-4">
    <ReleaseChangelog changelog={row.changelog} />
  </div>
);

export const ReleasesSection: FC<OfferingEditPanelProps> = ({
  offering,
  refetch,
}) => {
  const filter = useMemo(
    () => ({ offering_uuid: offering.uuid }),
    [offering.uuid],
  );
  const tableProps = useTable({
    table: 'offering-releases',
    filter,
    fetchData: createFetcher(marketplaceOfferingReleasesList),
  });

  return (
    <>
      <ReleaseSettingsCard offering={offering} refetch={refetch} />
      <Table<OfferingRelease>
        {...tableProps}
        title={translate('Releases')}
        columns={[
          {
            title: translate('Version'),
            render: ({ row }) => <>{row.version}</>,
          },
          {
            title: translate('Status'),
            render: ({ row }) => <ReleaseStatusBadge status={row.status} />,
          },
          {
            title: translate('Stability'),
            render: ({ row }) => (
              <ReleaseStabilityBadge stability={row.stability} />
            ),
          },
          {
            title: translate('Released at'),
            render: ({ row }) =>
              renderFieldOrDash(
                row.released_at ? formatDateTime(row.released_at) : null,
              ),
          },
          {
            title: translate('Upgrades from'),
            render: ({ row }) => renderFieldOrDash(row.min_upgrade_from),
          },
        ]}
        verboseName={translate('releases')}
        expandableRow={ReleaseExpandableRow}
        rowActions={({ row }) => (
          <ReleaseRowActions row={row} refetch={tableProps.fetch} />
        )}
        tableActions={
          <AddReleaseButton offering={offering} refetch={tableProps.fetch} />
        }
      />
    </>
  );
};
