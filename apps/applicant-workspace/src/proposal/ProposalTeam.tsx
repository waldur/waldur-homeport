import { useQueryClient } from '@tanstack/react-query';
import { ComponentProps, useCallback } from 'react';
import { Proposal, UserRoleDetails } from 'waldur-js-client';
import { TeamTable, TeamTableProps } from 'waldur-projects';
import {
  getArchivedCallReason,
  InviteToProposal,
  isRowOfArchivedCall,
  ProposalTeamSection,
  useProposalTeamRules,
} from 'waldur-proposals';
import { GRANTS_QUERY_KEY, lazyComponent } from 'waldur-shell';
import { useModal } from 'waldur-ui';

import { useProposalCall, useProposalViewer, useRoles } from '../queries';

import { useProposalSettings } from './settings';

const InviteToProposalDialog = lazyComponent(() =>
  import('./InviteToProposalDialog').then((module) => ({
    default: module.InviteToProposalDialog,
  })),
);

const NO_ROLES = [];

const MembersTable = (
  props: Omit<TeamTableProps<UserRoleDetails>, 'roles'>,
) => (
  <TeamTable<UserRoleDetails>
    {...props}
    roles={useRoles().data ?? NO_ROLES}
    showUsername={useProposalSettings().showUsername}
  />
);

/** The proposal's team, and adding, inviting and removing people as far as
 * the user may. */
export const ProposalTeam = ({
  proposal,
  onMembersLoad,
}: { proposal: Proposal } & Pick<
  ComponentProps<typeof ProposalTeamSection>,
  'onMembersLoad'
>) => {
  const { viewer } = useProposalViewer();
  const { data: roles } = useRoles();
  const { data: call } = useProposalCall(proposal.call_uuid);
  const { asksGrantReason, civilNumber, mailFooter } = useProposalSettings();
  const { openDialog } = useModal();
  const queryClient = useQueryClient();
  const refreshGrants = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: GRANTS_QUERY_KEY });
  }, [queryClient]);
  const rules = useProposalTeamRules(viewer, proposal, {
    readOnlyReason:
      call?.state === 'archived' || isRowOfArchivedCall(proposal)
        ? getArchivedCallReason()
        : undefined,
    onHandOver: refreshGrants,
  });
  const openInviteDialog = (invite: InviteToProposal) =>
    openDialog(InviteToProposalDialog, {
      ...invite,
      proposal,
      // The civil number column needs the width.
      size: civilNumber ? 'xl' : 'lg',
    });
  return (
    <ProposalTeamSection
      title={null}
      proposal={proposal}
      rules={rules}
      onMembersLoad={onMembersLoad}
      MembersTable={MembersTable}
      roles={roles ?? NO_ROLES}
      showGrantReason={asksGrantReason}
      openInviteDialog={openInviteDialog}
      mailFooter={mailFooter}
    />
  );
};
