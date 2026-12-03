import { FC, ReactNode, useMemo } from 'react';
import { Infosystem, InfosystemEnvironmentSummary } from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { OrganizationLink } from '@/customer/list/OrganizationLink';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import Table from '@/table/Table';
import { Column, TableProps } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { EnvironmentKindBadge } from './environments';
import { InfosystemStateBadge } from './InfosystemsTable';

const KIND_RANK = ['production', 'staging', 'test', 'development'];

const environmentColumns: Column<InfosystemEnvironmentSummary>[] = [
  {
    title: translate('Environment'),
    render: ({ row }) => (
      <Link
        state="infosystem.dashboard"
        params={{ infosystem_uuid: row.uuid }}
        label={row.name}
      />
    ),
  },
  {
    title: translate('Kind'),
    render: ({ row }) => <EnvironmentKindBadge kind={row.kind} />,
  },
  {
    title: translate('State'),
    render: ({ row }) => <InfosystemStateBadge state={row.state} />,
  },
  {
    title: translate('Project'),
    render: ({ row }) => row.project_name || translate('Whole organization'),
  },
  {
    title: translate('Components'),
    render: ({ row }) => row.components_count,
  },
];

/** An infosystem's environments, production first, each a link to its workspace. */
const EnvironmentsRow: FC<{ row: Infosystem }> = ({ row }) => {
  const environments = [...(row.environments || [])].sort(
    (a, b) => KIND_RANK.indexOf(a.kind) - KIND_RANK.indexOf(b.kind),
  );
  return environments.length ? (
    <SimpleTable<InfosystemEnvironmentSummary>
      rows={environments}
      columns={environmentColumns}
    />
  ) : (
    <span className="text-tertiary">{translate('No environments')}</span>
  );
};

/**
 * Infosystems as they are registered, with their environments: the
 * sidebar's list and an organization's tab.
 */
export const SystemsTable: FC<
  TableProps & {
    showOrganization?: boolean;
    standalone?: boolean;
    tableActions?: ReactNode;
    filters?: ReactNode;
  }
> = ({ showOrganization, standalone, ...tableProps }) => {
  const columns = useMemo<Column<Infosystem>[]>(
    () =>
      [
        {
          title: translate('Name'),
          id: 'name',
          keys: ['name'],
          render: ({ row }) => (
            <Link
              state="infosystem-overview"
              params={{ uuid: row.uuid }}
              label={row.name}
            />
          ),
          export: 'name',
        },
        showOrganization && {
          title: translate('Organization'),
          id: 'organization',
          keys: ['customer_name'],
          render: ({ row }) => (
            <OrganizationLink uuid={row.customer}>
              {row.customer_name}
            </OrganizationLink>
          ),
          export: 'customer_name',
        },
        {
          title: translate('Environments'),
          id: 'environments',
          keys: ['environments'],
          render: ({ row }) => row.environments?.length ?? 0,
          export: (row) =>
            (row.environments || [])
              .map((environment) => environment.name)
              .join(', '),
        },
        {
          title: translate('External reference'),
          id: 'external_ref',
          keys: ['external_ref'],
          render: ({ row }) => renderFieldOrDash(row.external_ref),
          export: 'external_ref',
        },
        {
          title: translate('Template'),
          id: 'template',
          keys: ['template_name'],
          render: ({ row }) => renderFieldOrDash(row.template_name),
          export: 'template_name',
          optional: true,
        },
        {
          title: translate('Created'),
          render: ({ row }) => formatDateTime(row.created),
          id: 'created',
          keys: ['created'],
          export: (row) => formatDateTime(row.created),
        },
      ].filter(Boolean) as Column<Infosystem>[],
    [showOrganization],
  );

  return (
    <Table<Infosystem>
      {...tableProps}
      columns={columns}
      title={translate('Infosystems')}
      verboseName={translate('infosystems')}
      hasQuery
      enableExport
      hasOptionalColumns
      expandableRow={EnvironmentsRow}
      standalone={standalone}
      showPageSizeSelector={standalone}
    />
  );
};
