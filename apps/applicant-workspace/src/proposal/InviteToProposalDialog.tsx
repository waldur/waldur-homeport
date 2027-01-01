import { useMemo } from 'react';
import { Proposal } from 'waldur-js-client';
import { InviteDialog } from 'waldur-projects';
import { InviteToProposal, ManagerHandOverHint } from 'waldur-proposals';

import { useRoles } from '../queries';

import { useProposalSettings } from './settings';

/** The shared invite dialog, for the roles the user may grant on a proposal. */
export const InviteToProposalDialog = ({
  proposal,
  roles: roleNames,
  refetch,
}: InviteToProposal & { proposal: Proposal }) => {
  const { data: roles } = useRoles();
  const { civilNumber, onlyOneRole } = useProposalSettings();
  const offered = useMemo(
    () => (roles ?? []).filter((role) => roleNames.includes(role.name)),
    [roles, roleNames],
  );
  return (
    <InviteDialog
      scope={proposal}
      roles={offered}
      civilNumber={civilNumber}
      onlyOneRole={onlyOneRole}
      refetch={refetch}
      renderHint={(chosen) => (
        <ManagerHandOverHint proposal={proposal} roleNames={chosen} invited />
      )}
    />
  );
};
