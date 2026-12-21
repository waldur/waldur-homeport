import { getAllPages, MAX_PAGE_SIZE } from 'waldur-api-client';
import {
  CallReviewerPool,
  callReviewerPoolsList,
  ExpertContract,
  MyAssignmentBatchDetail,
  MyAssignmentBatchStatusEnum,
  myAssignmentBatchesList,
  myAssignmentBatchesRetrieve,
  MyTask,
  proposalExpertContractsList,
  proposalMyTasksList,
  ProposalRoleAssignment,
  proposalRoleAssignmentsList,
  ProposalStates,
} from 'waldur-js-client';

/**
 * The lists an expert's open work is read from, for the portal's Reviews
 * pages and the Expert workspace alike: the same filters, so both list the
 * same work for the same user.
 */

/** The evaluator roles a user holds now, a role check's revoked ones left out. */
export const myEvaluatorRolesFilter = (userUuid: string) => ({
  user_uuid: userUuid,
  is_active: true,
});

/** The reviewer pool invitations sent to the signed-in user. */
export const MY_POOL_INVITATIONS_FILTER = { my_invitations: true } as const;

/** Assignment batches still waiting for the reviewer's answer. */
export const OPEN_ASSIGNMENT_BATCH_STATUSES: MyAssignmentBatchStatusEnum[] = [
  'sent',
];

/** Proposals still under evaluation, as the backend's task list counts them. */
const OPEN_PROPOSAL_STATES: ProposalStates[] = ['submitted', 'in_review'];

/**
 * The user's evaluator roles still to act on, on proposals still under
 * evaluation and with no conflict of interest standing: a role whose holder
 * has reported a conflict is no longer theirs to confirm while it stands.
 * Read once; `isConflictToConfirm` and `isAwaitingContract` tell them apart.
 */
export const fetchMyOpenRoles = (
  userUuid: string,
): Promise<ProposalRoleAssignment[]> =>
  getAllPages((page) =>
    proposalRoleAssignmentsList({
      query: {
        ...myEvaluatorRolesFilter(userUuid),
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  ).then((roles) =>
    roles.filter(
      (role) =>
        !role.has_standing_conflict &&
        OPEN_PROPOSAL_STATES.includes(role.proposal_state),
    ),
  );

/**
 * A role waiting for the conflict-of-interest confirmation that opens the
 * proposal to its holder, and not for an expert contract: the confirmation
 * is taken once the contract is signed. The backend's task list keeps the
 * same conditions.
 */
export const isConflictToConfirm = (role: ProposalRoleAssignment) =>
  Boolean(role.awaits_coi_confirmation) && !role.awaits_expert_contract;

/**
 * A role that gives nothing until an expert contract covering the
 * proposal's cut-off is signed: the call requires one, and the role was
 * granted without it.
 */
export const isAwaitingContract = (role: ProposalRoleAssignment) =>
  Boolean(role.awaits_expert_contract);

/**
 * Pool invitations the user can still answer: pending, and not past their
 * deadline, which the API reports before the expiry task has stored it.
 */
export const fetchMyOpenPoolInvitations = (): Promise<CallReviewerPool[]> =>
  getAllPages((page) =>
    callReviewerPoolsList({
      query: {
        ...MY_POOL_INVITATIONS_FILTER,
        invitation_status: ['pending'],
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  ).then((invitations) =>
    invitations.filter((invitation) => !invitation.is_expired),
  );

/**
 * Assignment batches waiting for the reviewer's answer, each with its
 * proposals. The list carries no items, so each batch is read on its own:
 * a reviewer has a handful at most. A batch that cannot be read -- one
 * closed between the two calls -- is left out rather than failing the rest.
 */
export const fetchMyOpenAssignmentBatches = async (): Promise<
  MyAssignmentBatchDetail[]
> => {
  const { data } = await myAssignmentBatchesList({
    query: { status: OPEN_ASSIGNMENT_BATCH_STATUSES },
  });
  const results = await Promise.allSettled(
    (data ?? []).map((batch) =>
      myAssignmentBatchesRetrieve({ path: { uuid: batch.uuid } }).then(
        (response) => response.data,
      ),
    ),
  );
  return results.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : [],
  );
};

/**
 * Whether the contract's call grants its expert roles only under a signed
 * contract. A backend that does not say is taken to require it, as before.
 */
const callRequiresContract = (contract: ExpertContract) =>
  (contract as ExpertContract & { call_requires_contract?: boolean })
    .call_requires_contract !== false;

/**
 * The user's expert contracts not yet signed on calls that require one: the
 * positions they hold give no access to a proposal until the contract is.
 * On a call that does not require it the contract is only on record, and
 * nothing waits for its signature.
 */
export const fetchMyUnsignedContracts = (
  userUuid: string,
): Promise<ExpertContract[]> =>
  getAllPages((page) =>
    proposalExpertContractsList({
      query: {
        user_uuid: userUuid,
        is_signed: false,
        page,
        page_size: MAX_PAGE_SIZE,
      },
    }),
  ).then((contracts) => contracts.filter(callRequiresContract));

/**
 * Everything waiting for the user across calls, soonest due first. With
 * `includeUpcoming`, followed by the steps not started yet that the user's
 * evaluator roles will work on (`is_upcoming`): nothing to do yet, and never
 * counted by the backend's summary. Only the Expert workspace asks for them;
 * the portal's Reviews pages list the open work alone.
 */
export const fetchMyTasks = ({
  includeUpcoming = false,
}: { includeUpcoming?: boolean } = {}): Promise<MyTask[]> =>
  getAllPages((page) =>
    proposalMyTasksList({
      query: {
        page,
        page_size: MAX_PAGE_SIZE,
        ...(includeUpcoming ? { include_upcoming: true } : {}),
      },
    }),
  );
