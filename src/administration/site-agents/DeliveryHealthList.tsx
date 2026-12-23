import { FC } from 'react';
import {
  marketplaceSiteAgentDeliveryHealthList,
  OfferingDeliveryHealth,
} from 'waldur-js-client';

import { Badge, HelpIcon } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { TableRequest, TableWithPortal } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { getAgentProblemDetail, getAgentProblemLabel } from './deliveryHealth';
import { DeliveryOfferingActions } from './DeliveryHealthActions';
import { DeliveryHealthExpandableRow } from './DeliveryHealthExpandableRow';
import { SyncProgressCell } from './SyncProgress';

// A count reads as a warning only when something is wrong.
const ProblemCount: FC<{ count: number }> = ({ count }) => (
  <Badge variant={count ? 'warning' : 'neutral'}>{count}</Badge>
);

// The definition sits in the header as a focusable help button, so it is
// reachable by keyboard and screen reader, not only by hovering a badge.
const titleWithHelp = (title: string, help: string) => (
  <>
    {title} <HelpIcon label={help} size={16} />
  </>
);

const columns: Column<OfferingDeliveryHealth>[] = [
  {
    title: translate('Offering'),
    render: ({ row }) => (
      <span className="text-primary">{row.offering_name}</span>
    ),
    id: 'offering_name',
  },
  {
    title: translate('Organization'),
    render: ({ row }) => <>{row.customer_name}</>,
    id: 'customer_name',
  },
  {
    title: titleWithHelp(
      translate('Sync progress'),
      translate(
        'Resources synced or created within the last two hours. The portal asks for a sync about once an hour.',
      ),
    ),
    exportTitle: translate('Sync progress'),
    render: ({ row }) => <SyncProgressCell sync={row.sync} />,
    id: 'sync',
  },
  {
    title: titleWithHelp(
      translate('Not applied'),
      translate(
        'Resources whose reported QoS does not match their pause or downscale, including a lifted pause the backend still applies.',
      ),
    ),
    exportTitle: translate('Not applied'),
    render: ({ row }) => <ProblemCount count={row.flags_not_applied} />,
    id: 'flags_not_applied',
  },
  {
    title: titleWithHelp(
      translate('Not confirmed'),
      translate(
        'Resources asked to sync again whose last sync is over a day old.',
      ),
    ),
    exportTitle: translate('Not confirmed'),
    render: ({ row }) => <ProblemCount count={row.never_confirmed} />,
    id: 'never_confirmed',
  },
  {
    title: titleWithHelp(
      translate('Not verifiable'),
      translate(
        'Paused or downscaled resources whose QoS the offering does not set, so whether it was applied cannot be told. Counted only, not listed.',
      ),
    ),
    exportTitle: translate('Not verifiable'),
    render: ({ row }) => <Badge variant="neutral">{row.not_verifiable}</Badge>,
    id: 'not_verifiable',
  },
  {
    title: titleWithHelp(
      translate('Agents'),
      translate(
        'Outdated: older than 1.0.8rc7, which re-applies a pause whose message it missed. Unknown version: no version the portal can read. Silent: not heard from for over an hour.',
      ),
    ),
    exportTitle: translate('Agents'),
    render: ({ row }) =>
      row.agents.length ? (
        <div className="flex items-center gap-3 whitespace-nowrap">
          {row.agents.map((agent) => (
            <div key={agent.uuid} className="flex items-center gap-1">
              <span>
                {agent.name} {renderFieldOrDash(agent.version)}
              </span>
              {agent.problems.map((problem) => (
                <Badge
                  key={problem}
                  variant="warning"
                  tooltip={
                    problem === 'silent'
                      ? agent.last_run
                        ? translate('Last run {date}', {
                            date: formatDateTime(agent.last_run),
                          })
                        : translate('Never ran')
                      : getAgentProblemDetail(problem)
                  }
                >
                  {getAgentProblemLabel(problem)}
                </Badge>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <span className="text-tertiary">
          {translate('No agent registered')}
        </span>
      ),
    id: 'agents',
  },
];

// One request returns every offering: page it here. The table calls this on
// open and on refresh, so the counts are always the server's current ones.
// Offerings with problems come first, so none is left on a later page.
const fetchDeliveryHealth = async (request: TableRequest) => {
  const { data } = await marketplaceSiteAgentDeliveryHealthList();
  const rows = [...data].sort(
    (a, b) => Number(b.has_problems) - Number(a.has_problems),
  );
  return createClientPaginatedFetcher(rows)(request);
};

export const DeliveryHealthList: FC<TableWithPortal> = ({ portal }) => {
  const tableProps = useTable({
    table: 'SiteAgentDeliveryHealth',
    fetchData: fetchDeliveryHealth,
  });

  return (
    <Table<OfferingDeliveryHealth>
      {...tableProps}
      columns={columns}
      title={translate('Resource delivery')}
      verboseName={translate('site agent offerings')}
      expandableRow={DeliveryHealthExpandableRow}
      rowActions={({ row }) => (
        <DeliveryOfferingActions row={row} refetch={tableProps.fetch} />
      )}
      portal={portal}
      hasActionBar={false}
      cardBordered={false}
      fullWidth
    />
  );
};
