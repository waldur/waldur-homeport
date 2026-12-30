import { useMemo } from 'react';

import { useProposalTeamRules as useSharedRules } from 'waldur-proposals';

import { useArchivedCallReason } from '@/proposals/archivedCall';
import { Proposal } from '@/proposals/types';
import { UsersService } from '@/user/UsersService';
import { useUser } from '@/workspace/hooks';

import { useProposalEditLocked } from './proposalEditLock';
import { proposalViewer } from './teamRules';

const refreshCurrentUser = () => {
  UsersService.refreshCurrentUser().catch(() => {});
};

/** The shared team rules, for the portal's user and proposal page. */
export const useProposalTeamRules = (proposal: Proposal | undefined) => {
  const user = useUser();
  const viewer = useMemo(() => proposalViewer(user), [user]);
  return useSharedRules(viewer, proposal, {
    locked: useProposalEditLocked(),
    // An archived call's proposals are read-only, their teams included.
    readOnlyReason: useArchivedCallReason(),
    onHandOver: refreshCurrentUser,
  });
};
