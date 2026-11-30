import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import {
  ResourceProject,
  marketplaceResourceProjectsListUsersList,
  MarketplaceResourceProjectsListUsersListData,
  userInvitationsCount,
  UserInvitationsCountData,
} from 'waldur-js-client';

import { Avatar } from 'waldur-ui';

import { fetchResultCount, fixURL } from '@/core/api';
import { renderRoleExpirationDate } from '@/customer/team/TeamTableComponent';
import { isFeatureVisible } from '@/features/connect';
import { UserFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { ActionsDropdown, ActionsMenu } from '@/table/ActionsDropdown';
import { createFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import { EmbeddedTabs } from '@/table/EmbeddedTabs';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';
import { RoleField } from '@/user/affiliations/RoleField';
import { useUser } from '@/workspace/hooks';

import {
  canManageResourceTeam,
  getTeamRoleActions,
} from '../users/canManageResourceTeam';
import { DeleteUserAction } from '../users/DeleteUserAction';
import { ResourcePermissionsLogButton } from '../users/ResourcePermissionsLogButton';
import { ResourceTeamAddDropdown } from '../users/ResourceTeamAddDropdown';
import { UpdateUserExpirationAction } from '../users/UpdateUserExpirationAction';

import { ResourceUserInvitationsList } from './ResourceUserInvitationsList';

interface ResourceProjectExpandableProps {
  row: ResourceProject;
  resource?;
  offering?;
}

export const ResourceProjectExpandable: FC<ResourceProjectExpandableProps> = ({
  row: project,
  resource,
  offering,
}) => {
  const user = useUser();
  const canManage = canManageResourceTeam(user, {
    scope: 'resource_project',
    scopeUuid: project.uuid,
    projectUuid: resource?.project_uuid,
    customerUuid: resource?.customer_uuid,
  });
  const projectScopeUrl = fixURL(
    `/marketplace-resource-projects/${project.uuid}/`,
  );

  const tableProps = useTable({
    table: `resource-project-users-${project.uuid}`,
    fetchData: createFetcher(marketplaceResourceProjectsListUsersList, {
      path: {
        uuid: project.uuid,
      } satisfies MarketplaceResourceProjectsListUsersListData['path'],
    }),
  });

  // The Invitations table is lazy-mounted (unmountOnExit), so its row count is
  // unavailable until the tab is opened. Fetch the count separately to keep the
  // tab badge correct up-front.
  const invitationsCount = useQuery({
    queryKey: ['resource-project-invitations-count', project.uuid],
    queryFn: () =>
      userInvitationsCount({
        query: {
          scope: projectScopeUrl,
        } satisfies UserInvitationsCountData['query'],
      }).then(fetchResultCount),
  });

  return (
    <ExpandableContainer className="border border-secondary rounded-lg">
      <EmbeddedTabs
        defaultValue="active"
        header={
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 border-b border-b-secondary">
            <span className="text-base font-medium text-primary">
              {translate('Team')}
            </span>
            <div className="flex items-center gap-1.5">
              <ActionsMenu
                toggle="labeled"
                size="sm"
                variant="tertiary"
                label={translate('Actions')}
              >
                <ResourcePermissionsLogButton scopeUrl={projectScopeUrl} />
              </ActionsMenu>
              {canManage && resource ? (
                <ResourceTeamAddDropdown
                  scope="resource_project"
                  scopeUuid={project.uuid}
                  scopeUrl={projectScopeUrl}
                  scopeLabel={project.name}
                  projectUuid={resource.project_uuid}
                  customerUuid={resource.customer_uuid}
                  offering={offering}
                  size="sm"
                  refetch={tableProps.fetch}
                />
              ) : null}
            </div>
          </div>
        }
        tabs={[
          {
            key: 'active',
            title: translate('Active'),
            count: tableProps.pagination.resultCount,
            countLoading: tableProps.loading,
            content: (
              <Table
                {...tableProps}
                columns={[
                  {
                    title: translate('Member'),
                    render: ({ row }) => (
                      <div className="flex items-center gap-1.5">
                        <Avatar
                          src={row.user_image}
                          name={row.user_full_name}
                        />
                        <p className="mb-0">
                          {row.user_full_name || DASH_ESCAPE_CODE}
                        </p>
                      </div>
                    ),
                    copyField: (row) => row.user_full_name,
                  },
                  isFeatureVisible(UserFeatures.show_username) && {
                    title: translate('Username'),
                    render: ({ row }) => row.user_username,
                    copyField: (row) => row.user_username,
                    className: 'w-1/4',
                  },
                  {
                    title: translate('Email'),
                    render: ({ row }) => row.user_email || DASH_ESCAPE_CODE,
                    copyField: (row) => row.user_email,
                  },
                  {
                    title: translate('Role in project'),
                    render: RoleField,
                    className: 'w-1/4',
                  },
                  {
                    title: translate('Role expiration'),
                    render: ({ row }) => renderRoleExpirationDate(row),
                    className: 'w-[45px]',
                  },
                ]}
                verboseName={translate('team members')}
                hasActionBar={false}
                hoverShadow={false}
                cardBordered={false}
                initialPageSize={5}
                minHeight="auto"
                rowActions={({ row }) => {
                  const { canUpdate, canDelete } = getTeamRoleActions(user, {
                    scope: 'resource_project',
                    scopeUuid: project.uuid,
                    projectUuid: resource?.project_uuid,
                    customerUuid: resource?.customer_uuid,
                    memberUuid: row.user_uuid,
                  });
                  if (!canUpdate && !canDelete) return null;
                  const actionRow = {
                    ...row,
                    scope_type: 'resource_project' as const,
                    scope_uuid: project.uuid,
                  };
                  return (
                    <ActionsDropdown
                      row={actionRow}
                      refetch={tableProps.fetch}
                      size="sm"
                    >
                      {canUpdate && (
                        <UpdateUserExpirationAction
                          row={actionRow}
                          refetch={tableProps.fetch}
                        />
                      )}
                      {canDelete && (
                        <DeleteUserAction
                          row={actionRow}
                          refetch={tableProps.fetch}
                        />
                      )}
                    </ActionsDropdown>
                  );
                }}
              />
            ),
          },
          {
            key: 'invitations',
            title: translate('Invitations'),
            count: invitationsCount.data,
            countLoading: invitationsCount.isLoading,
            content: (
              <ResourceUserInvitationsList
                resource={resource}
                offering={offering}
                scopeUuid={project.uuid}
                scopeUrl={projectScopeUrl}
                scopeLabel={project.name}
                contentType="resource_project"
                hasActionBar={false}
              />
            ),
          },
        ]}
      />
    </ExpandableContainer>
  );
};
