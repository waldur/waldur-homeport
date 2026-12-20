import { useMemo } from 'react';
import { formatDateTime, translate } from 'waldur-i18n-runtime';
import { OfferingDemand } from 'waldur-js-client';
import { Page, PageHeader } from 'waldur-layout';
import {
  DemandComponentsRow,
  DemandRoundRow,
  groupDemandRows,
} from 'waldur-proposals';
import { Column, QueryTable, withRows } from 'waldur-table';

import { PAGE_TITLES, PortalLink } from '../components';
import { DASH } from '../format';
import { publicCallUrl } from '../links';
import { Provider } from '../providers';
import { useOfferingDemand } from '../queries';

const count = (group: OfferingDemand | null) =>
  group?.proposals_count ? String(group.proposals_count) : DASH;

/**
 * One row per offering, call and round, as the portal's Demand page has
 * them: proposals still being decided, accepted and closed counted apart.
 * Opening a row shows, per component, what each group asks and was awarded,
 * and what the call's pools have left.
 */
export const DemandPage = ({ provider }: { provider?: Provider }) => {
  const query = useOfferingDemand(provider?.uuid);
  const rows = useMemo(
    () => (query.data ? groupDemandRows(query.data) : undefined),
    [query.data],
  );

  const columns: Column<DemandRoundRow>[] = [
    {
      id: 'offering',
      title: translate('Offering'),
      render: ({ row }) => row.offering_name,
    },
    {
      id: 'call',
      title: translate('Call'),
      // A draft call has no public page yet.
      render: ({ row }) => (
        <PortalLink
          href={
            row.call_state === 'draft' ? null : publicCallUrl(row.call_uuid)
          }
        >
          {row.call_name}
        </PortalLink>
      ),
    },
    {
      id: 'round',
      title: translate('Round'),
      render: ({ row }) => row.round_name,
    },
    {
      id: 'cutoff',
      title: translate('Cut-off'),
      render: ({ row }) =>
        row.round_cutoff_time ? formatDateTime(row.round_cutoff_time) : DASH,
    },
    {
      id: 'pending',
      title: translate('Pending'),
      render: ({ row }) => count(row.pending),
    },
    {
      id: 'accepted',
      title: translate('Accepted'),
      render: ({ row }) => count(row.accepted),
    },
    {
      id: 'closed',
      title: translate('Closed'),
      render: ({ row }) => count(row.closed),
    },
  ];

  return (
    <Page>
      <PageHeader
        title={PAGE_TITLES.demand()}
        description={translate(
          'Proposals asking for your offerings, by call and round. Expand a round for the amounts per component and what the call’s pools have left.',
        )}
      />
      <QueryTable
        table="provider-calls-demand"
        query={withRows(query, rows)}
        columns={columns}
        rowKey="key"
        expandableRow={DemandComponentsRow}
        emptyMessage={translate(
          'No call has proposals for your offerings yet.',
        )}
      />
    </Page>
  );
};
