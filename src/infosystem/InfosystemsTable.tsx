import { FC, ReactNode, useMemo } from 'react';
import { InfosystemEnvironment } from 'waldur-js-client';

import { Badge } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { OrganizationLink } from '@/customer/list/OrganizationLink';
import { translate } from '@/i18n';
import { ProjectLink } from '@/project/ProjectLink';
import { ActionsDropdown } from '@/table/ActionsDropdown';
import Table from '@/table/Table';
import { Column, DropdownActionItemType, TableProps } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import { useCanDeleteInfosystems, useCanManageInfosystems } from './hooks';
import {
  InfosystemDeleteAction,
  InfosystemDiscoverAction,
  InfosystemEditAction,
} from './InfosystemActions';
import { getStateLabel } from './utils';

const STATE_VARIANTS = {
  draft: 'neutral',
  active: 'success',
  retired: 'warning',
} as const;

export const InfosystemStateBadge: FC<{ state?: string }> = ({ state }) =>
  state ? (
    <Badge variant={STATE_VARIANTS[state] || 'neutral'}>
      {getStateLabel(state)}
    </Badge>
  ) : null;

/** The actions on an infosystem of the organization the user may take. */
const useInfosystemActions = (
  customerUuid: string,
  infosystemUuid?: string,
) => {
  const canUpdate = useCanManageInfosystems(customerUuid, infosystemUuid);
  const canDelete = useCanDeleteInfosystems(customerUuid, infosystemUuid);
  return useMemo(
    () =>
      [
        canUpdate && InfosystemEditAction,
        canUpdate && InfosystemDiscoverAction,
        canDelete && InfosystemDeleteAction,
      ].filter(Boolean) as DropdownActionItemType<InfosystemEnvironment>[],
    [canUpdate, canDelete],
  );
};

const RowActions: FC<{ row: InfosystemEnvironment; refetch(): void }> = ({
  row,
  refetch,
}) => {
  // Each row may belong to another organization, with other roles on it,
  // and a project member sees infosystems they may not change.
  const actions = useInfosystemActions(row.customer, row.uuid);
  return actions.length ? (
    <ActionsDropdown row={row} refetch={refetch} actions={actions} />
  ) : null;
};

/** Infosystems, as the sidebar's list and an organization's tab show them. */
export const InfosystemsTable: FC<
  TableProps & {
    showOrganization?: boolean;
    /**
     * A page of its own (the sidebar's list), drawn as the Projects and
     * Organizations lists are: title and Add above the table, with a page
     * size selector. An organization's tab leaves it out.
     */
    standalone?: boolean;
    tableActions?: ReactNode;
    filters?: ReactNode;
  }
> = ({ showOrganization, standalone, ...tableProps }) => {
  const columns = useMemo<Column<InfosystemEnvironment>[]>(
    () =>
      [
        {
          title: translate('Name'),
          id: 'name',
          keys: ['name'],
          orderField: 'name',
          render: ({ row }) => (
            <Link
              state="infosystem.dashboard"
              params={{ infosystem_uuid: row.uuid }}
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
          title: translate('Project'),
          id: 'project',
          keys: ['project', 'project_name'],
          render: ({ row }) =>
            row.project ? (
              <ProjectLink
                row={{ uuid: row.project, name: row.project_name }}
              />
            ) : (
              translate('Whole organization')
            ),
          export: (row) => row.project_name || translate('Whole organization'),
        },
        {
          title: translate('State'),
          id: 'state',
          keys: ['state'],
          render: ({ row }) => <InfosystemStateBadge state={row.state} />,
          export: (row) => getStateLabel(row.state),
        },
        {
          title: translate('Components'),
          id: 'components',
          keys: ['components_count'],
          render: ({ row }) => row.components_count,
          export: 'components_count',
        },
        {
          title: translate('External reference'),
          id: 'external_ref',
          keys: ['external_ref'],
          render: ({ row }) => renderFieldOrDash(row.external_ref),
          export: 'external_ref',
        },
        !showOrganization && {
          title: translate('Description'),
          id: 'description',
          keys: ['description'],
          render: ({ row }) => renderFieldOrDash(row.description),
          export: 'description',
        },
        {
          title: translate('Created'),
          render: ({ row }) => formatDateTime(row.created),
          orderField: 'created',
          id: 'created',
          keys: ['created'],
          export: (row) => formatDateTime(row.created),
        },
        {
          title: translate('Modified'),
          render: ({ row }) => formatDateTime(row.modified),
          orderField: 'modified',
          id: 'modified',
          keys: ['modified'],
          optional: true,
          export: (row) => formatDateTime(row.modified),
        },
      ].filter(Boolean) as Column<InfosystemEnvironment>[],
    [showOrganization],
  );

  return (
    <Table<InfosystemEnvironment>
      {...tableProps}
      columns={columns}
      title={translate('Infosystems')}
      verboseName={translate('infosystems')}
      hasQuery
      enableExport
      hasOptionalColumns
      standalone={standalone}
      showPageSizeSelector={standalone}
      rowActions={({ row }) => (
        <RowActions row={row} refetch={tableProps.fetch} />
      )}
    />
  );
};
