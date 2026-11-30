import { FC, useState } from 'react';
import type { ToSConsentDashboard } from 'waldur-js-client';

import { BaseButton } from 'waldur-ui';

import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';

type TableType =
  'versionAdoption' | 'consentStatus' | 'acceptedTrend' | 'revokedTrend';

interface TosDataTablesProps {
  data: ToSConsentDashboard;
  selectedTable: TableType;
}

interface CountRow {
  label: string;
  count: number;
}

const RECENT_MONTHS = 4;

const getColumns = (
  labelTitle: string,
  countTitle: string,
): Column<CountRow>[] => [
  { title: labelTitle, render: ({ row }) => <>{row.label}</> },
  {
    title: countTitle,
    render: ({ row }) => <>{row.count}</>,
    className: 'text-end',
    headerClassName: 'text-end',
  },
];

const CountTable: FC<{
  columns: Column<CountRow>[];
  rows: CountRow[];
  collapsible?: boolean;
}> = ({ columns, rows, collapsible }) => {
  const [showAll, setShowAll] = useState(false);
  const canCollapse = collapsible && rows.length > RECENT_MONTHS;
  const visibleRows =
    canCollapse && !showAll ? rows.slice(-RECENT_MONTHS) : rows;

  return (
    <>
      {rows.length > 0 ? (
        <SimpleTable columns={columns} rows={visibleRows} rowKey="label" />
      ) : (
        <p className="text-center text-quaternary">
          {translate('No data available')}
        </p>
      )}
      {canCollapse && (
        <div className="text-center mt-1.5">
          <BaseButton
            variant="text-primary"
            size="sm"
            onClick={() => setShowAll(!showAll)}
            label={
              showAll
                ? translate('Show recent months')
                : translate('Show all months')
            }
          />
        </div>
      )}
    </>
  );
};

const toMonthRows = (
  items: ToSConsentDashboard['accepted_consents_over_time'] = [],
) => items.map((item) => ({ label: item.date, count: item.count }));

export const TosDataTables: FC<TosDataTablesProps> = ({
  data,
  selectedTable,
}) => {
  switch (selectedTable) {
    case 'versionAdoption':
      return (
        <CountTable
          columns={getColumns(translate('Version'), translate('Users'))}
          rows={data.tos_version_adoption.map((item) => ({
            label: item.version,
            count: item.users_count,
          }))}
        />
      );
    case 'consentStatus':
      return (
        <CountTable
          columns={getColumns(translate('Status'), translate('Count'))}
          rows={[
            {
              label: translate('Accepted'),
              count: data.accepted_consents_count,
            },
            {
              label: translate('Pending'),
              count:
                data.active_users_count -
                data.accepted_consents_count -
                data.revoked_consents_count,
            },
            {
              label: translate('Revoked'),
              count: data.revoked_consents_count,
            },
          ]}
        />
      );
    case 'acceptedTrend':
      return (
        <CountTable
          key="acceptedTrend"
          columns={getColumns(translate('Month'), translate('Count'))}
          rows={toMonthRows(data.accepted_consents_over_time)}
          collapsible
        />
      );
    case 'revokedTrend':
      return (
        <CountTable
          key="revokedTrend"
          columns={getColumns(translate('Month'), translate('Count'))}
          rows={toMonthRows(data.revoked_consents_over_time)}
          collapsible
        />
      );
  }
};
