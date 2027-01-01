import { Grants, holdsPermission, isCurrentGrant } from 'waldur-api-client';
import { filterRolesByType, TeamRole } from 'waldur-projects';
import { ProposalViewer } from 'waldur-proposals';

/** The signed-in user as the shared rules of a proposal's team read them. */
export const toProposalViewer = (
  grants: Grants,
  roles: TeamRole[],
): ProposalViewer => ({
  uuid: grants.userUuid,
  permissions: grants.permissions.filter((grant) => isCurrentGrant(grant)),
  can: (permission, { scopeId, callOrganizerId }) =>
    grants.isStaff ||
    holdsPermission(grants, permission, [
      { type: 'global' },
      { type: 'call_organizer', uuid: callOrganizerId },
      { type: 'call', uuid: scopeId },
      { type: 'proposal', uuid: scopeId },
    ]),
  proposalRoleNames: filterRolesByType(roles, ['proposal']).map(
    (role) => role.name,
  ),
});
