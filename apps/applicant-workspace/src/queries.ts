import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  Proposal,
  proposalProposalsRetrieve,
  proposalPublicCallsRetrieve,
  rolesList,
} from 'waldur-js-client';
import { fetchMyTasks } from 'waldur-proposals';
import { fetchRuntimeConfig } from 'waldur-runtime-config';
import { useCurrentUser, useGrants } from 'waldur-shell';

import { isApplicantTask } from './links';
import { toProposalViewer } from './proposal/viewer';

/** Every query of the app sits under this key: an action refetches them all. */
export const APPLICANT_WORKSPACE_QUERY_KEY = 'applicant-workspace';

/**
 * What waits for the user as an applicant: changes to submit, a step to
 * answer, an award to accept. Read again on every return, as most of the work
 * itself is done in the portal.
 */
export const useApplicantTasks = () => {
  const userUuid = useCurrentUser()?.uuid;
  return useQuery({
    queryKey: [APPLICANT_WORKSPACE_QUERY_KEY, 'tasks', userUuid],
    queryFn: async () => (await fetchMyTasks()).filter(isApplicantTask),
    enabled: Boolean(userUuid),
    refetchOnWindowFocus: 'always',
  });
};

/** The deployment's configuration: the project-name pattern, call-only. */
export const useDeploymentConfig = () =>
  useQuery({
    queryKey: [APPLICANT_WORKSPACE_QUERY_KEY, 'config'],
    queryFn: fetchRuntimeConfig,
    staleTime: Infinity,
  });

/** The deployment's roles, for their names and to pick from. */
export const useRoles = () =>
  useQuery({
    // Not under the app's key: no action here changes them.
    queryKey: ['applicant-roles'],
    queryFn: () =>
      getAllPages((page) =>
        rolesList({
          query: {
            field: [
              'uuid',
              'name',
              'description',
              'content_type',
              'template_name',
              'is_active',
              'is_system_role',
            ],
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
    staleTime: Infinity,
  });

/** The user as the shared rules of a proposal's team read them. */
export const useProposalViewer = () => {
  const grants = useGrants();
  const roles = useRoles();
  const viewer = useMemo(
    () =>
      grants.data && roles.data
        ? toProposalViewer(grants.data, roles.data)
        : undefined,
    [grants.data, roles.data],
  );
  return {
    viewer,
    isLoading: grants.isLoading || roles.isLoading,
    isError: grants.isLoadingError || roles.isLoadingError,
    refetch: () => Promise.all([grants.refetch(), roles.refetch()]),
  };
};

/** The key the shared team rules refresh a proposal under. */
export const proposalKey = (proposalUuid: string) => ['Proposal', proposalUuid];

/** The proposal; null when it is not open to the user (refused, or not there
 * for them), which is no error to report. */
export const useProposal = (proposalUuid: string) =>
  useQuery<Proposal | null>({
    queryKey: proposalKey(proposalUuid),
    queryFn: () =>
      proposalProposalsRetrieve({ path: { uuid: proposalUuid } })
        .then((response) => response.data)
        .catch((error) => {
          if ([403, 404].includes(error?.response?.status)) return null;
          throw error;
        }),
  });

/** What the proposal's form and page read of its call, under the key the
 * shared form reloads it by. */
export const useProposalCall = (callUuid?: string) =>
  useQuery({
    queryKey: ['ProposalCall', callUuid],
    queryFn: () =>
      proposalPublicCallsRetrieve({
        path: { uuid: callUuid },
        query: {
          field: [
            'uuid',
            'name',
            'compliance_checklist',
            'proposal_field_config',
            'evaluation_start',
            'allowed_duration_months',
            'state',
            // Cast: compliance_checklist is a protected call's field.
          ] as any,
        },
      }).then((response) => response.data),
    enabled: Boolean(callUuid),
    staleTime: Infinity,
  });
