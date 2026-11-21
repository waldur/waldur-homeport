import { FC, useMemo, useState } from 'react';
import { Binding, Infosystem, infosystemBindingsList } from 'waldur-js-client';

import { Switch } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { getOriginLabel, getScopeLabel } from './labels';

export const BindingsTab: FC<{ infosystem: Infosystem }> = ({ infosystem }) => {
  const [showHistory, setShowHistory] = useState(false);
  const filter = useMemo(
    () =>
      showHistory
        ? { infosystem_uuid: infosystem.uuid }
        : { infosystem_uuid: infosystem.uuid, is_live: true },
    [infosystem.uuid, showHistory],
  );
  const tableProps = useTable({
    table: `InfosystemBindings-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemBindingsList),
    filter,
  });

  const columns = useMemo<Column<Binding>[]>(
    () =>
      [
        {
          title: translate('Resource'),
          render: ({ row }) => row.resource_name,
          export: 'resource_name',
        },
        {
          title: translate('Component'),
          render: ({ row }) => row.component_name,
          export: 'component_name',
        },
        {
          title: translate('Object inside'),
          render: ({ row }) => getScopeLabel(row),
          export: (row) => getScopeLabel(row),
        },
        {
          title: translate('Origin'),
          render: ({ row }) => getOriginLabel(row.origin),
          export: (row) => getOriginLabel(row.origin),
        },
        {
          title: translate('Bound at'),
          render: ({ row }) => formatDateTime(row.bound_at),
          export: (row) => formatDateTime(row.bound_at),
        },
        showHistory && {
          title: translate('Unbound at'),
          render: ({ row }) =>
            row.unbound_at
              ? formatDateTime(row.unbound_at)
              : translate('Still bound'),
          export: (row) =>
            row.unbound_at ? formatDateTime(row.unbound_at) : '',
        },
        showHistory && {
          title: translate('Unbind reason'),
          render: ({ row }) => renderFieldOrDash(row.unbind_reason),
          export: 'unbind_reason',
        },
      ].filter(Boolean) as Column<Binding>[],
    [showHistory],
  );

  return (
    <Table<Binding>
      {...tableProps}
      columns={columns}
      title={translate('Bindings')}
      verboseName={translate('bindings')}
      enableExport
      tableActions={
        <Switch
          label={translate('Show ended bindings')}
          checked={showHistory}
          onCheckedChange={setShowHistory}
        />
      }
    />
  );
};
