import { FC } from 'react';

import { InviteDialog } from 'waldur-projects';
import { ManagerHandOverHint } from 'waldur-proposals';

import { ENV } from '@/core/config';
import { isFeatureVisible } from '@/features/connect';
import { InvitationsFeatures } from '@/FeaturesEnums';
import { isMultipleRolesPerScopeDisabled } from '@/permissions/existingRoles';

import { RestrictionsInfoCard } from '../RestrictionsInfoCard';
import { InvitationContext } from '../types';
import { useInvitationRoles } from '../useInvitationRoles';
import { useProjectManagerInviteBlock } from '../useProjectManagerInviteBlock';

import { BulkUpload } from './BulkUpload';
import { getImportedRows } from './getImportedRows';

const getCivilNumberOptions = () =>
  isFeatureVisible(InvitationsFeatures.conceal_civil_number)
    ? undefined
    : {
        label: ENV.plugins.WALDUR_CORE.INVITATION_CIVIL_NUMBER_LABEL,
        required: isFeatureVisible(InvitationsFeatures.civil_number_required),
      };

/** The shared invite dialog, with the roles the viewer can invite to, the
 * import from a file and the portal's own rules. */
export const InvitationCreateDialog: FC<{ resolve: InvitationContext }> = ({
  resolve,
}) => {
  const { customer, project, scope } = resolve;
  const { roles, defaultRole, defaultProject } = useInvitationRoles(resolve);
  return (
    <InviteDialog
      scope={scope}
      scopeLabel={resolve.scopeLabel}
      customer={customer}
      project={project}
      roles={roles}
      civilNumber={getCivilNumberOptions()}
      onlyOneRole={isMultipleRolesPerScopeDisabled()}
      defaultProjectUuid={project?.uuid || defaultProject?.uuid}
      useBlockedReason={useProjectManagerInviteBlock}
      refetch={resolve.refetch}
      renderTop={(setRows) => (
        <>
          {resolve.enableBulkUpload ? (
            <BulkUpload
              onImport={(items) =>
                setRows(
                  getImportedRows(items, {
                    roles,
                    defaultRole,
                    defaultProject,
                    projects: resolve.roleTypes?.includes('customer')
                      ? (customer?.projects ?? [])
                      : undefined,
                  }),
                )
              }
            />
          ) : null}
          <RestrictionsInfoCard customer={customer} project={project} />
        </>
      )}
      renderHint={
        resolve.roleTypes?.includes('proposal')
          ? (roleNames) => (
              <ManagerHandOverHint
                proposal={scope}
                roleNames={roleNames}
                invited
              />
            )
          : undefined
      }
    />
  );
};
