import { useQuery } from '@tanstack/react-query';
import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import { getErrorBody } from 'waldur-auth-core';
import {
  ChecklistResponse,
  Proposal,
  proposalProposalsChecklistRetrieve,
  proposalProposalsResourcesList,
  proposalProposalsRetrieve,
  RequestedResource,
} from 'waldur-js-client';
import {
  fetchProposalWorkflowStates,
  proposalWorkflowStatesKey,
} from 'waldur-proposals';

import { EXPERT_WORKSPACE_QUERY_KEY } from '../queries';

const statusOf = (error: any): number | undefined =>
  error?.response?.status ?? error?.status;

/** The backend's answer when a call has no application form. */
const NO_CHECKLIST = 'No checklist configured for this object';

/** Read once per visit: the expert reads, nothing on the page changes it. */
const READ_ONCE = { refetchOnWindowFocus: false } as const;

/**
 * The proposal, as the API shows it to the user: null when it is not open
 * to them (refused, or not there for them), which is no error to report.
 */
export const useProposal = (proposalUuid: string, enabled: boolean) =>
  useQuery<Proposal | null>({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, 'proposal', proposalUuid],
    queryFn: () =>
      proposalProposalsRetrieve({ path: { uuid: proposalUuid } })
        .then((response) => response.data)
        .catch((error) => {
          if ([403, 404].includes(statusOf(error))) return null;
          throw error;
        }),
    enabled,
    ...READ_ONCE,
  });

/**
 * The application form with the applicant's answers. Null when the call has
 * none (the API answers 400 with its detail), or the user may not read the
 * answers.
 */
export const useProposalChecklist = (proposalUuid: string) =>
  useQuery<ChecklistResponse | null>({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, 'checklist', proposalUuid],
    queryFn: () =>
      // The whole form, as the portal reads it: which questions the answers
      // hide is worked out here.
      proposalProposalsChecklistRetrieve({
        path: { uuid: proposalUuid },
        query: { include_all: true },
      })
        .then((response) => response.data)
        .catch((error) => {
          // An expired session is no missing form: it fails, and the
          // shell's sign-in handling takes over.
          const status = statusOf(error);
          if (
            (status === 400 && getErrorBody(error)?.detail === NO_CHECKLIST) ||
            status === 403
          ) {
            return null;
          }
          throw error;
        }),
    ...READ_ONCE,
  });

/** What the proposal asks of the call's offerings, a row per request. */
export const useRequestedResources = (proposalUuid: string, enabled: boolean) =>
  useQuery<RequestedResource[]>({
    queryKey: [EXPERT_WORKSPACE_QUERY_KEY, 'requested', proposalUuid],
    queryFn: () =>
      getAllPages((page) =>
        proposalProposalsResourcesList({
          path: { uuid: proposalUuid },
          query: { page, page_size: MAX_PAGE_SIZE },
        }),
      ),
    enabled,
    ...READ_ONCE,
  });

/** The proposal's workflow steps, the latest run of each. */
export const useWorkflowStates = (proposalUuid: string, enabled = true) =>
  useQuery({
    queryKey: proposalWorkflowStatesKey(proposalUuid),
    queryFn: () => fetchProposalWorkflowStates(proposalUuid),
    enabled,
    // Read again when the user comes back to the tab, as the tasks are: what
    // a report waits for follows the steps.
    refetchOnWindowFocus: 'always',
  });
