import { useMemo } from 'react';
import { projectsListUsersList, UserRoleDetails } from 'waldur-js-client';

import { TeamTableComponent } from '@/customer/team/TeamTableComponent';
import { getProjectRoles } from '@/permissions/utils';
import { createFetcher } from '@/table/api';
import {
  ProjectsListUsersFilter,
  selectProjectsListUsersFilter,
} from '@/table/generated/ProjectsListUsersFilter';
import { Column } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { useProject } from '@/workspace/hooks';

import { ProjectPermisionActions } from './ProjectPermisionActions';
import { ProjectPermissionsLogButton } from './ProjectPermissionsLogButton';
import { ProjectUsersBulkRemoveButton } from './ProjectUsersBulkRemoveButton';
import { SyncMembersButton } from './SyncMembersButton';
import { useTeamTableTabs } from './tabs';
import { TeamDropdownActions } from './TeamDropdownActions';
import { useRedirectCourseProjects } from './utils';

const mandatoryFields = [
  // Required for actions
  'user_uuid',
  'user_email',
  'expiration_time',
  'user_full_name',
  'role_name',
  'user_username',
  // Marks grants made by the SRAM integration
  'source',
];

const TeamSecondaryDropdownActions = ({ project, refetch }) => {
  // For removed projects, only show permissions log (read-only)
  if (project?.is_removed) {
    return (
      <ProjectPermissionsLogButton projectId={project?.uuid} asDropdownItem />
    );
  }

  return (
    <>
      <SyncMembersButton project={project} refetch={refetch} />
      <ProjectPermissionsLogButton projectId={project?.uuid} asDropdownItem />
    </>
  );
};

export const ProjectUsersList = ({
  hideTabs = false,
  project,
  extraColumns,
  hideExpiration,
  inDialog,
}: {
  hideTabs?: boolean;
  project?: any;
  /** Columns after the Team table's own, e.g. the membership review's. */
  extraColumns?: Column<UserRoleDetails>[];
  hideExpiration?: boolean;
  /** In a dialog: no title row, the 40px toolbar, small controls, and no
   * table border inside the card's (as FeatureRulesDialog). */
  inDialog?: boolean;
}) => {
  const values = useFilterValues('project-users');

  const filter = useMemo(() => selectProjectsListUsersFilter(values), [values]);

  const currentProject = useProject();

  const _project = project || currentProject;

  const tableProps = useTable({
    table: 'project-users',
    syncFiltersToURL: true,
    fetchData: createFetcher(projectsListUsersList, {
      path: { uuid: _project?.uuid },
    }),
    queryField: 'search_string',
    filter,
    mandatoryFields,
  });

  const tabs = useTeamTableTabs(_project);

  useRedirectCourseProjects(_project);

  return (
    <TeamTableComponent<UserRoleDetails>
      {...tableProps}
      context="project"
      userFieldPrefix="user_"
      extraColumns={extraColumns}
      hideExpiration={hideExpiration}
      tabs={!hideTabs && tabs}
      {...(inDialog && {
        hideTitle: true,
        hideRefresh: true,
        headerClassName: 'min-h-[40px] py-0',
        dropdownActionsSize: 'sm' as const,
        minHeight: 'auto',
        className:
          '[&_[data-slot=table-responsive]]:border-0 [&_.table-toolbar-search_input]:h-9',
      })}
      tableActions={
        <TeamDropdownActions
          project={_project}
          refetch={tableProps.fetch}
          size={inDialog ? 'sm' : undefined}
        />
      }
      dropdownActions={
        <TeamSecondaryDropdownActions
          project={_project}
          refetch={tableProps.fetch}
        />
      }
      showExportInDropdown
      rowActions={({ row, fetch }) => (
        <ProjectPermisionActions
          row={row}
          fetch={fetch}
          projectUuid={_project?.uuid}
          customerUuid={_project?.customer_uuid}
          project={_project}
        />
      )}
      filters={<ProjectsListUsersFilter projectRoles={getProjectRoles()} />}
      enableMultiSelect
      multiSelectActions={({ rows, refetch }) => (
        <ProjectUsersBulkRemoveButton
          rows={rows}
          refetch={refetch}
          project={_project}
          size={inDialog ? 'sm' : undefined}
        />
      )}
    />
  );
};
