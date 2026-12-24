import { useSelector } from 'react-redux';
import { Project } from 'waldur-js-client';

import { ServiceAccountCreateButton } from '@/customer/service-accounts/ServiceAccountCreateAction';
import { translate } from '@/i18n';
import { InvitationCreateButton } from '@/invitations/actions/create/InvitationCreateButton';
import { ActionsMenu } from '@/table/ActionsDropdown';
import { getTableState } from '@/table/selectors';

import { CourseAccountCreateButton } from '../course-accounts/CourseAccountCreateAction';

import { AddUserButton } from './AddUserButton';

interface TeamDropdownActionsProps {
  project: Project;
  refetch?(): void;
  size?: 'sm' | 'lg';
}

export const TeamDropdownActions = ({
  project,
  refetch,
  size = 'lg',
}: TeamDropdownActionsProps) => {
  const tableState = useSelector(
    getTableState('marketplace-project-service-accounts'),
  );
  const isServiceAccountLimitReached =
    project.max_service_accounts > 0 &&
    tableState?.pagination?.resultCount >= project.max_service_accounts;

  const isCourseProject = project.kind === 'course';

  // Don't render Add dropdown for removed projects
  if (project.is_removed) {
    return null;
  }

  return (
    <ActionsMenu side="bottom" toggle="add" size={size} align="start">
      {!isCourseProject && (
        <InvitationCreateButton
          project={project}
          roleTypes={['project']}
          refetch={refetch}
          enableBulkUpload={true}
        />
      )}

      {!isCourseProject && (
        <AddUserButton project={project} refetch={refetch} />
      )}
      {project.max_service_accounts !== 0 && (
        <ServiceAccountCreateButton
          context="project"
          scope={project}
          refetch={refetch}
          disabled={isServiceAccountLimitReached}
          tooltip={
            isServiceAccountLimitReached
              ? translate('Maximum number of service accounts has been reached')
              : undefined
          }
        />
      )}
      <CourseAccountCreateButton project={project} refetch={refetch} />
    </ActionsMenu>
  );
};
