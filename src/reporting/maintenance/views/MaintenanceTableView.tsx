import { FC, useEffect, useMemo } from 'react';
import { MaintenanceAnnouncement } from 'waldur-js-client';

import { DeltaValue, Tooltip } from 'waldur-ui';
import { Badge } from 'waldur-ui';

import { formatMediumDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { getMaintenanceState } from '@/maintenance/utils';
import { createClientPaginatedFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { MaintenanceReportingExpandableRow } from '../MaintenanceReportingExpandableRow';
import {
  formatDuration,
  getMaxImpactLevel,
  IMPACT_LABELS,
  MAINTENANCE_TYPE_LABELS,
} from '../utils';

interface MaintenanceTableViewProps {
  announcements: MaintenanceAnnouncement[];
}

export const MaintenanceTableView: FC<MaintenanceTableViewProps> = ({
  announcements,
}) => {
  const tableProps = useTable({
    table: 'MaintenanceReportingTable',
    fetchData: createClientPaginatedFetcher(announcements),
  });

  // Refetch when data changes
  useEffect(() => {
    tableProps.fetch();
  }, [announcements]);

  const columns: Column<MaintenanceAnnouncement>[] = useMemo(
    () => [
      {
        title: translate('Title'),
        render: ({ row }) => row.name,
      },
      {
        title: translate('Provider'),
        render: ({ row }) => row.service_provider_name,
      },
      {
        title: translate('Offerings'),
        render: ({ row }) => (
          <span className="text-quaternary">
            {row.affected_offerings.length} {translate('offerings')}
          </span>
        ),
      },
      {
        title: translate('Scheduled'),
        render: ({ row }) => (
          <>
            <span className="block whitespace-nowrap">
              {formatMediumDateTime(row.scheduled_start)}
            </span>
            <span className="block whitespace-nowrap text-quaternary">
              {formatMediumDateTime(row.scheduled_end)}
            </span>
          </>
        ),
      },
      {
        title: translate('Actual'),
        render: ({ row }) => {
          if (!row.actual_start && !row.actual_end) {
            return <span className="text-quaternary">{DASH_ESCAPE_CODE}</span>;
          }
          return (
            <>
              <span className="block whitespace-nowrap">
                {row.actual_start
                  ? formatMediumDateTime(row.actual_start)
                  : DASH_ESCAPE_CODE}
              </span>
              <span className="block whitespace-nowrap text-quaternary">
                {row.actual_end
                  ? formatMediumDateTime(row.actual_end)
                  : DASH_ESCAPE_CODE}
              </span>
            </>
          );
        },
      },
      {
        title: (
          <Tooltip
            label={translate('Difference between actual end and scheduled end')}
          >
            <span>{translate('Overrun')}</span>
          </Tooltip>
        ),
        orderField: 'overrun_minutes',
        render: ({ row }) => {
          // The backend's actual end minus scheduled end: running over is
          // the bad direction.
          if (
            row.overrun_minutes === null ||
            row.overrun_minutes === undefined
          ) {
            return <span className="text-quaternary">{DASH_ESCAPE_CODE}</span>;
          }
          return (
            <DeltaValue
              value={row.overrun_minutes}
              format={formatDuration}
              invert
              // A badge, as the table's other states are, not coloured text.
              as="badge"
              size="sm"
            />
          );
        },
      },
      {
        title: translate('State'),
        render: ({ row }) => {
          const state = getMaintenanceState(row.state);
          return (
            <Badge variant={state.color} size="sm" shape="pill" tone="outline">
              {state.label}
            </Badge>
          );
        },
      },
      {
        title: translate('Type'),
        render: ({ row }) =>
          renderFieldOrDash(MAINTENANCE_TYPE_LABELS[row.maintenance_type || 1]),
      },
      {
        title: translate('Max impact'),
        render: ({ row }) => {
          const maxImpact = getMaxImpactLevel(row);
          return renderFieldOrDash(IMPACT_LABELS[maxImpact]);
        },
      },
    ],
    [],
  );

  return (
    <Table<MaintenanceAnnouncement>
      {...tableProps}
      columns={columns}
      showPageSizeSelector
      verboseName={translate('Maintenance records')}
      hasQuery
      expandableRow={MaintenanceReportingExpandableRow}
    />
  );
};
