import { DateTime } from 'luxon';
import { useMemo } from 'react';
import {
  NestedRound,
  ProposalReviewStateEnum,
  ProtectedRound,
  ProtectedRoundRequest,
} from 'waldur-js-client';
import { User } from 'waldur-js-client';

import { BadgeVariant, IBreadcrumbItem } from 'waldur-ui';

import { translate } from '@/i18n';
import { usePresetBreadcrumbItems } from '@/navigation/header/breadcrumb/utils';
import { PermissionEnum, RoleEnum } from '@/permissions/enums';
import { hasPermission } from '@/permissions/hasPermission';
import {
  AllocationTime,
  Call,
  CallOfferingState,
  CallState,
  ProposalState,
} from '@/proposals/types';
import { useUser } from '@/workspace/hooks';
import {
  checkIsOwnerOrStaff,
  checkIsStaffOrSupport,
} from '@/workspace/selectors';

// Allocation timing is a call-level policy on the allocation decision workflow
// step (not per-round): 'on_decision' provisions immediately, 'fixed_date' uses
// the round's allocation date.
export const getAllocationTimeOptions = () =>
  [
    { value: 'on_decision', label: translate('On decision') },
    { value: 'fixed_date', label: translate('Fixed date') },
  ] as { value: AllocationTime; label: string }[];

export const getCallStateOptions = () =>
  [
    { value: 'archived', label: translate('Archived') },
    { value: 'active', label: translate('Active') },
    { value: 'draft', label: translate('Draft') },
  ] as { value: CallState; label: string }[];

export const formatCallState = (value: CallState) =>
  getCallStateOptions().find((option) => option.value === value)?.label ||
  value;

const getCallOfferingStateOptions = () =>
  [
    { value: 'requested', label: translate('Requested') },
    { value: 'accepted', label: translate('Accepted') },
    { value: 'canceled', label: translate('Canceled') },
  ] as { value: CallOfferingState; label: string }[];

export const formatCallOfferingState = (value: CallOfferingState) =>
  getCallOfferingStateOptions().find((option) => option.value === value)
    ?.label || value;

export const getProposalStateOptions = () =>
  [
    {
      label: translate('Draft'),
      value: 'draft',
    },
    {
      label: translate('Submitted'),
      value: 'submitted',
    },
    {
      label: translate('In review'),
      value: 'in_review',
    },
    {
      label: translate('Accepted'),
      value: 'accepted',
    },
    {
      label: translate('Rejected'),
      value: 'rejected',
    },
    {
      label: translate('Canceled'),
      value: 'canceled',
    },
  ] as { value: ProposalState; label: string }[];

export const getNonCanceledProposalStates = () => {
  const proposalStates = getProposalStateOptions();
  return proposalStates
    .filter((state) => state.value !== 'canceled')
    .map((state) => state.value);
};

export const formatProposalState = (value: ProposalState) =>
  getProposalStateOptions().find((option) => option.value === value)?.label ||
  value;

export const getReviewStateOptions = () =>
  [
    { value: 'in_review', label: translate('In review') },
    { value: 'submitted', label: translate('Submitted') },
    { value: 'rejected', label: translate('Rejected') },
  ] as { value: ProposalReviewStateEnum; label: string }[];

export const formatReviewState = (value: ProposalReviewStateEnum) =>
  getReviewStateOptions().find((option) => option.value === value)?.label ||
  value;

/**
 * The same states, named from the reviewer's own side.
 *
 * `in_review` describes the proposal — it is under review — which in a
 * reviewer's own list reads as "someone is handling this" when it means "you
 * have not done this yet". `rejected` is likewise the system's word for the
 * reviewer having declined the assignment.
 *
 * Only for a reviewer looking at their own work; a manager reading someone
 * else's review wants the neutral wording.
 */
export const getOwnReviewStateOptions = () =>
  [
    { value: 'in_review', label: translate('To do') },
    { value: 'submitted', label: translate('Submitted') },
    { value: 'rejected', label: translate('Declined') },
  ] as { value: ProposalReviewStateEnum; label: string }[];

export const formatOwnReviewState = (value: ProposalReviewStateEnum) =>
  getOwnReviewStateOptions().find((option) => option.value === value)?.label ||
  value;

export const getReviewStateBadgeVariant = (
  value: ProposalReviewStateEnum,
): BadgeVariant =>
  value === 'in_review' || value === 'submitted'
    ? 'warning'
    : value === 'rejected'
      ? 'danger'
      : 'secondary';

export const isReviewInFinalState = (state: ProposalReviewStateEnum) =>
  !['in_review'].includes(state);

/** Whether the user is the reviewer the review is assigned to. */
export const isOwnReview = (
  user: Pick<User, 'uuid'> | null | undefined,
  review: { reviewer_uuid?: string | null } | null | undefined,
): boolean => !!review?.reviewer_uuid && review.reviewer_uuid === user?.uuid;

/**
 * Why the user may not submit, send back or comment on a review, or nothing
 * when they may. As on the server, that is the review's reviewer and staff
 * only: a call manager reads every review of their call but writes none.
 */
export const getReviewActionsLockedReason = (
  user: Pick<User, 'uuid' | 'is_staff'> | null | undefined,
  review: { reviewer_uuid?: string | null } | null | undefined,
): string | undefined => {
  if (user?.is_staff || isOwnReview(user, review)) {
    return undefined;
  }
  return translate(
    'Only the reviewer assigned to this review can submit it, send it back or add comments.',
  );
};

export const getRoundStatus = (
  round: NestedRound,
): { label: string; value: string; color: BadgeVariant } | null | undefined => {
  if (!round) {
    return null;
  } else if (round.status === 'scheduled') {
    return {
      label: translate('Scheduled'),
      value: round.status,
      color: 'secondary',
    };
  } else if (round.status === 'open') {
    return { label: translate('Open'), value: round.status, color: 'success' };
  } else if (round.status === 'ended') {
    return { label: translate('Ended'), value: round.status, color: 'danger' };
  }
};

export const getRoundsWithStatus = (rounds: NestedRound[]) =>
  rounds.map((round) => ({
    ...round,
    status: getRoundStatus(round),
  }));

/**
 * The call's first round, while it is open or yet to open.
 *
 * Null for a call that is not active: an archived call keeps its rounds for
 * the record, but whatever their dates say, none of them takes proposals.
 */
export const getActiveRound = (call: Pick<Call, 'state' | 'rounds'>) => {
  if (call.state !== 'active') return null;
  // Rounds come sorted open, scheduled, then ended (PublicCallSerializer).
  const first = call.rounds[0];
  return first && (first.status === 'open' || first.status === 'scheduled')
    ? first
    : null;
};

export const getArchivedCallNotice = () =>
  translate('This call is archived and no longer accepts proposals.');

export const getCallStatus = (
  call: Call,
): { label: string; color: BadgeVariant } => {
  if (call.state == 'active')
    return { label: translate('Active'), color: 'success' };
  else if (call.state == 'draft')
    return { label: translate('Draft'), color: 'danger' };
  else if (call.state == 'archived')
    return { label: translate('Archived'), color: 'neutral' };
  else {
    return { label: call.state, color: 'secondary' };
  }
};

const ROUND_TIME_FIELDS = ['start_time', 'cutoff_time', 'allocation_date'];
const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/;

/**
 * The round form's times as instants the server can store.
 *
 * The pickers give a wall-clock time with no zone, meant in the time zone
 * the form names; the server would read such a time as UTC and shift it by
 * the zone's offset. A time left as it was loaded keeps its own offset.
 */
export const roundTimesInZone = <T extends Record<string, any>>(
  values: T,
): T => {
  const zone = values.timezone || DateTime.local().zoneName;
  const result: Record<string, any> = { ...values };
  for (const field of ROUND_TIME_FIELDS) {
    const value = result[field];
    if (typeof value === 'string' && value && !HAS_ZONE.test(value)) {
      result[field] = DateTime.fromISO(value, { zone }).toISO();
    }
  }
  return result as T;
};

export const getRoundInitialValues = (
  round: ProtectedRound,
): ProtectedRoundRequest => ({
  ...round,
  // FIX: we don't have timezone in round object on the backend?
  // @ts-ignore
  timezone: DateTime.local().zoneName,
});

/**
 * Whether the user may write to this call.
 *
 * The single frontend statement of the backend's gate on ProtectedCallViewSet:
 * `permission_factory(UPDATE_CALL, CALL_PERMISSION_SOURCES)` with sources
 * `["*", "manager"]` — the permission held either on the call itself, where a
 * CALL.MANAGER role sits, or on its managing organisation, where a
 * CUSTOMER.CALL_ORGANIZER role is bound. Both roles ship carrying CALL.UPDATE.
 *
 * Every surface that asks "may this user edit the call?" goes through here, so
 * the answer cannot drift between the page body, the action menu and the
 * navigation that leads to them.
 */
export const canUpdateCall = (user: User, call: Call): boolean =>
  Boolean(
    hasPermission(user, {
      permission: PermissionEnum.UPDATE_CALL,
      scopeId: call?.uuid,
      callOrganizerId: call?.manager_uuid,
    }),
  );

/**
 * Whether the user may drive a round's lifecycle: close it early, start the
 * decision stage, publish its results, complete it and record its adoption.
 * The backend asks for CALL.CLOSE_ROUNDS alone, held on the call or on its
 * managing organisation, and not for CALL.UPDATE: a role may carry either
 * without the other.
 */
export const canCloseRounds = (user: User, call: Call): boolean =>
  Boolean(
    hasPermission(user, {
      permission: PermissionEnum.CLOSE_ROUNDS,
      scopeId: call?.uuid,
      callOrganizerId: call?.manager_uuid,
    }),
  );

/**
 * What the rounds table offers on a round: editing it (CALL.UPDATE on a call
 * that is not archived) and its lifecycle actions (CALL.CLOSE_ROUNDS). Null
 * when neither applies, and the row menu is shown disabled.
 */
export const getRoundMenuAccess = (
  user: User,
  call: Call,
  isReadOnly: boolean,
): { canUpdate: boolean; canCloseRounds: boolean } | null => {
  const canUpdate = !isReadOnly;
  const closeRounds = call?.state !== 'archived' && canCloseRounds(user, call);
  return canUpdate || closeRounds
    ? { canUpdate, canCloseRounds: closeRounds }
    : null;
};

/**
 * Mirrors the backend gate on the call's reports: CALL.UPDATE on the call or
 * its organisation, or staff and support. Narrower than
 * `canAccessCallManagement`, which also admits organization owners and so
 * opens the Manage page to some who may not read its reports.
 */
export const canReadCallReports = (user: User, call: Call): boolean =>
  canUpdateCall(user, call) || Boolean(checkIsStaffOrSupport(user));

/** Mirrors the backend gate on the export endpoints. Narrower than
 * `canAccessCallManagement`, which also admits organization owners. */
export const canExportCall = (user: User, call: Call): boolean =>
  canUpdateCall(user, call) || Boolean(checkIsStaffOrSupport(user));

/** Mirrors the backend's `_may_read_call_workflow`: the call's workflow
 * configuration and its calendar are for the call's team, staff and
 * support, never the panel, reviewers or applicants. */
export const canReadCallWorkflow = (user: User, call: Call): boolean =>
  canUpdateCall(user, call) || Boolean(checkIsStaffOrSupport(user));

/**
 * Whether the user may open the call's management surfaces at all — the Edit
 * and Manage pages and the tab strip that leads to them.
 *
 * Broader than `canUpdateCall` on purpose, and the distinction matters: an
 * organization owner holds no CALL.UPDATE (so every field stays read-only) but
 * does hold the call team-management permissions, exercised from the Team tab
 * inside the Edit page. Gating page access on `canUpdateCall` alone would
 * strand them.
 *
 * Support users are admitted too, read-only: the backend lets them read every
 * call and its management data but grants them no write, so every control on
 * these pages stays disabled or hidden for them.
 *
 * Reviewers and panel members satisfy none of these, which is the point: they
 * can read a call through the API to do their reviewing, but these pages are
 * not theirs, whether they arrive by link or by typed URL.
 */
export const canAccessCallManagement = (user: User, call: Call): boolean =>
  canUpdateCall(user, call) ||
  checkIsOwnerOrStaff({ uuid: call?.customer_uuid } as any, user) ||
  Boolean(checkIsStaffOrSupport(user));

/**
 * Whether the user may open the call's Edit page, where its rounds are
 * listed. Everyone `canAccessCallManagement` admits, and also whoever holds
 * CALL.CLOSE_ROUNDS on the call or its managing organisation without
 * CALL.UPDATE: they drive the rounds' lifecycle from the rounds table and get
 * every other part of the page read-only. The Manage page stays theirs only
 * if `canAccessCallManagement` says so.
 */
export const canOpenCallEditPage = (user: User, call: Call): boolean =>
  canAccessCallManagement(user, call) || canCloseRounds(user, call);

/**
 * Whether the user is on the call's team in any role: a manager, organiser,
 * reviewer or panel member, an owner of the call's organisation, or staff and
 * support. Those are the people the backend lets read the call through the
 * protected endpoints, where the rounds carry their lifecycle and adoption
 * record. Applicants and anonymous visitors only ever see the public call.
 */
export const isOnCallTeam = (
  user: User | null | undefined,
  call: Call | null | undefined,
): boolean =>
  Boolean(user && call) &&
  (Boolean(
    user.permissions?.some(
      (permission) =>
        permission.scope_type === 'call' && permission.scope_uuid === call.uuid,
    ),
  ) ||
    canAccessCallManagement(user, call));

const isOnTeamOfRoundProposal = (
  user: User,
  round?: { proposals?: { uuid: string }[] | null } | null,
): boolean => {
  const proposalUuids = new Set(
    (round?.proposals ?? []).map((proposal) => proposal.uuid),
  );
  return Boolean(
    proposalUuids.size &&
    user.permissions?.some(
      (permission) =>
        permission.scope_type === 'proposal' &&
        proposalUuids.has(permission.scope_uuid),
    ),
  );
};

/**
 * Whether the user reads the committee's record of the call's rounds -- their
 * ranking and meeting notes: whoever manages the call, and its panel members.
 * Reviewers and applicants do not. Given a round, nobody but staff on the team
 * of one of its proposals does either. The backend also leaves out whoever has
 * a conflict of interest on record with one of them, which the user's roles do
 * not show.
 */
export const canReadRoundCommittee = (
  user: User | null | undefined,
  call: Call | null | undefined,
  round?: { proposals?: { uuid: string }[] | null } | null,
): boolean =>
  Boolean(user && call) &&
  (canAccessCallManagement(user, call) ||
    Boolean(
      user.permissions?.some(
        (permission) =>
          permission.scope_type === 'call' &&
          permission.scope_uuid === call.uuid &&
          permission.role_name === RoleEnum.CALL_PANEL_MEMBER,
      ),
    )) &&
  (Boolean(user.is_staff) || !isOnTeamOfRoundProposal(user, round));

/**
 * Whether the user may manage the call's reviewers — invite to the pool,
 * generate and confirm matches, create and send assignment batches, resolve
 * conflicts of interest. Mirrors the backend's MANAGE_PROPOSAL_REVIEW gate,
 * held on the call or on its managing organisation.
 */
export const canManageCallReviews = (user: User, call: Call): boolean =>
  Boolean(
    hasPermission(user, {
      permission: PermissionEnum.MANAGE_PROPOSAL_REVIEW,
      scopeId: call?.uuid,
      callOrganizerId: call?.manager_uuid,
    }),
  );

/**
 * Whether the user reads who reviews the call: its reviewer pool and the
 * reviewers' profiles, conflicts of interest, disclosures, bids and
 * suggestions. The backend shows these to whoever manages the call's review
 * (`canManageCallReviews`), to staff and support, and to holders of a
 * site-wide CALL.LIST grant; everyone else gets them empty. Narrower than
 * `canAccessCallManagement`: an organization owner opens the Manage page
 * without reading any of this.
 */
export const canReadCallReviewers = (user: User, call: Call): boolean =>
  canManageCallReviews(user, call) ||
  Boolean(checkIsStaffOrSupport(user)) ||
  // No scope given: only a site-wide grant answers.
  Boolean(hasPermission(user, { permission: PermissionEnum.LIST_CALLS }));

export const checkIsCallManager = (call: Call, user: User): boolean =>
  !!user?.permissions?.find(
    (permission) =>
      permission.scope_type === 'call' &&
      permission.scope_uuid === call?.uuid &&
      permission.role_name === RoleEnum.CALL_MANAGER,
  );

export const useCallBreadcrumbItems = (
  call: Pick<Call, 'customer_uuid' | 'customer_name' | 'name'>,
): IBreadcrumbItem[] => {
  const { getOrganizationsBreadcrumbItem, getOrganizationBreadcrumbItem } =
    usePresetBreadcrumbItems();

  return useMemo(
    () => [
      getOrganizationsBreadcrumbItem(),
      call?.customer_uuid
        ? getOrganizationBreadcrumbItem({
            uuid: call.customer_uuid,
            name: call?.customer_name || '...',
          })
        : {
            key: 'organization.dashboard',
            text: '...',
          },
      {
        key: 'call-list',
        text: translate('Calls for proposals'),
        to: 'call-management.call-list',
        params: call ? { uuid: call.customer_uuid } : undefined,
        ellipsis: 'xl',
      },
      {
        key: 'call',
        text: call?.name || '...',
        truncate: true,
        active: true,
      },
    ],
    [call],
  );
};

/**
 * Simplified breadcrumb for public call pages.
 * Uses public routes that don't require organization access.
 */
export const usePublicCallBreadcrumbItems = (
  call: Pick<Call, 'name'>,
): IBreadcrumbItem[] => {
  // A signed-in user goes back to the calls area they browse calls in, with
  // its tabs; only an anonymous visitor to the bare public list.
  const user = useUser();
  return useMemo(
    () => [
      {
        key: 'calls-list',
        text: translate('Calls for proposals'),
        to: user ? 'calls-for-proposals-dashboard' : 'public-calls.list-public',
      },
      {
        key: 'call',
        text: call?.name || '...',
        truncate: true,
        active: true,
      },
    ],
    [call, user],
  );
};

// Tooltip explaining why a call's fields are read-only, for the disabled edit
// controls on the call-edit tabs. Only ever called when the call is read-only,
// and state is the archived case, so anything else is a permission block:
// draft and active calls are editable by whoever holds UPDATE_CALL.
export const getCallReadOnlyReason = (call?: { state?: string }): string =>
  call?.state === 'archived'
    ? translate('This call is archived and cannot be edited.')
    : translate('You do not have permission to edit this call.');
