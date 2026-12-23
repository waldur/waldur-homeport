import { FC, useMemo } from 'react';

import { CostPoliciesListTable } from '@/customer/cost-policies/CostPoliciesList';
import { translate } from '@/i18n';
import { useProject, useUser } from '@/workspace/hooks';

import { canManageProjectCostPolicies } from './projectCostPolicyAccess';

/** The project's cost policies: read-only for its members, managed by
 * organization owners and staff, as the API allows. */
export const ProjectCostPolicies: FC = () => {
  const project = useProject();
  const user = useUser();
  const projectUuid = project?.uuid;
  const filter = useMemo(() => ({ project_uuid: projectUuid }), [projectUuid]);

  if (!project) {
    return null;
  }
  const canManage = canManageProjectCostPolicies(user, project);

  return (
    <CostPoliciesListTable
      table="ProjectCostPolicies"
      title={translate('Cost policies')}
      filter={filter}
      hideColumns={['project']}
      hasQuery={false}
      createProject={project}
      {...(canManage ? {} : { rowActions: null, tableActions: null })}
    />
  );
};
