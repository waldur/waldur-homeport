import { FC, useMemo } from 'react';
import { infosystemEnvironmentsList } from 'waldur-js-client';

import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { useTable } from '@/table/useTable';
import { useProject } from '@/workspace/hooks';

import { InfosystemsTable } from './InfosystemsTable';
import { ProjectInfosystemExpandableRow } from './ProjectInfosystemExpandableRow';

/**
 * The infosystems linked to the project in the workspace: those of the
 * project, and those of its organization with a resource of the project
 * bound to one of their components now. They are created and changed on the
 * organization's list.
 */
export const ProjectInfosystemsList: FC = () => {
  const project = useProject();
  const filter = useMemo(
    () => ({ linked_project_uuid: project?.uuid }),
    [project?.uuid],
  );
  const tableProps = useTable({
    table: 'ProjectInfosystemsList',
    fetchData: createFetcher(infosystemEnvironmentsList),
    filter,
    queryField: 'name',
  });

  return (
    <InfosystemsTable
      {...tableProps}
      expandableRow={ProjectInfosystemExpandableRow}
      emptyMessage={translate(
        'No infosystem holds a resource of this project, and none belongs to it.',
      )}
    />
  );
};
