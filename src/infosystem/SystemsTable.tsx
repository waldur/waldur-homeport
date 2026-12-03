import { FC, ReactNode, useMemo } from 'react';
import { Infosystem } from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { OrganizationLink } from '@/customer/list/OrganizationLink';
import { translate } from '@/i18n';
import Table from '@/table/Table';
import { Column, TableProps } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { EnvironmentKindBadge, getKindLabel } from './environments';

/** An infosystem's environments, each a link to its workspace. */
const EnvironmentChips: FC<{ row: Infosystem }> = ({ row }) =>
  row.environments?.length ? (
    <span className="inline-flex flex-wrap items-center gap-2">
      {row.environments.map((environment) => (
        <Link
          key={environment.uuid}
          state="infosystem.dashboard"
          params={{ infosystem_uuid: environment.uuid }}
          className="inline-flex items-center gap-1"
          aria-label={environment.name}
        >
          <EnvironmentKindBadge kind={environment.kind} />
          {environment.name !== getKindLabel(environment.kind) && (
            <span className="text-sm">{environment.name}</span>
          )}
        </Link>
      ))}
    </span>
  ) : (
    translate('No environments')
  );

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
          render: ({ row }) => <EnvironmentChips row={row} />,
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
      standalone={standalone}
      showPageSizeSelector={standalone}
    />
  );
};
