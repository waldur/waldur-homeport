import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  chairedPanels,
  fetchCallWorkflowSteps,
  fetchMyAvailability,
  fetchPanelAssignmentSummary,
  fetchPanelMemberRoles,
  fetchPanelProposals,
  fetchProposalRoleHistory,
  fetchRoleCandidates,
} from 'waldur-proposals';
import { useCurrentUser } from 'waldur-shell';

import { EXPERT_WORKSPACE_QUERY_KEY } from '../queries';

/**
 * Every query of the Panel pages sits under the app's key, so a pick
 * refetches them all: the holders, the summary and each expert's load.
 */
const panelKey = (...parts: string[]) => [
  EXPERT_WORKSPACE_QUERY_KEY,
  'panel',
  ...parts,
];

/**
 * The panels the user chairs, one per coming round, from their own
 * availability rows. A user who chairs none gets an empty list, and no
 * Panels entry.
 */
export const useChairedPanels = () => {
  const userUuid = useCurrentUser()?.uuid;
  const query = useQuery({
    queryKey: panelKey('availability', userUuid ?? ''),
    queryFn: fetchMyAvailability,
    enabled: Boolean(userUuid),
  });
  const panels = useMemo(() => chairedPanels(query.data ?? []), [query.data]);
  return { ...query, panels, isLoading: !userUuid || query.isLoading };
};

export const usePanelProposals = (roundUuid: string, panelUuid: string) =>
  useQuery({
    queryKey: panelKey('proposals', roundUuid, panelUuid),
    queryFn: () => fetchPanelProposals(roundUuid, panelUuid),
  });

export const usePanelSummary = (
  callUuid: string,
  roundUuid: string,
  panelUuid: string,
) =>
  useQuery({
    queryKey: panelKey('summary', callUuid, roundUuid, panelUuid),
    queryFn: () => fetchPanelAssignmentSummary(callUuid, roundUuid, panelUuid),
  });

export const usePanelMemberRoles = (callUuid: string) =>
  useQuery({
    queryKey: panelKey('roles', callUuid),
    queryFn: () => fetchPanelMemberRoles(callUuid),
  });

export const useCallWorkflowSteps = (callUuid: string) =>
  useQuery({
    queryKey: panelKey('steps', callUuid),
    queryFn: () => fetchCallWorkflowSteps(callUuid),
  });

export const useProposalRoleHistory = (proposalUuid: string) =>
  useQuery({
    queryKey: panelKey('holders', proposalUuid),
    queryFn: () => fetchProposalRoleHistory(proposalUuid),
  });

export const useRoleCandidates = (proposalUuid: string, roleUuid: string) =>
  useQuery({
    queryKey: panelKey('candidates', proposalUuid, roleUuid),
    queryFn: () => fetchRoleCandidates(proposalUuid, roleUuid),
  });
