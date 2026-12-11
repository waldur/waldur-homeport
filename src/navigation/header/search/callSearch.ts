import type {
  Proposal,
  ProposalReview,
  ProtectedCall,
  PublicCall,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { getServiceAccessMode } from '@/marketplace/serviceAccessMode';
import { RoleEnum } from '@/permissions/enums';
import { ownProposalViews } from '@/proposals/proposal/proposalView';
import { isOnProposalTeam } from '@/proposals/team/teamRules';

export type SearchGroup =
  | 'proposals'
  | 'calls'
  | 'reviews'
  | 'organizations'
  | 'projects'
  | 'resources';

export const CALL_GROUPS: SearchGroup[] = ['proposals', 'calls', 'reviews'];
const MARKETPLACE_GROUPS: SearchGroup[] = [
  'organizations',
  'projects',
  'resources',
];

// A reviewer holds the reviewer role on the call or on one of its rounds, so
// holding a review to write is a role here too.
const CALL_SCOPE_TYPES = ['call', 'round', 'call_organizer', 'proposal'];
const MARKETPLACE_SCOPE_TYPES = [
  'customer',
  'project',
  'resource',
  'resource_project',
];

const holdsRoleOn = (user, scopeTypes: string[]) =>
  Boolean(
    user?.permissions?.some((permission) =>
      scopeTypes.includes(permission.scope_type),
    ),
  );

export interface SearchLayout {
  /** The groups searched, in the order the tabs and All results list them. */
  groups: SearchGroup[];
  /** Whether calls, proposals and reviews are searched at all. */
  searchesCalls: boolean;
  /** Whether they lead, the organisations, projects and resources after. */
  callsFirst: boolean;
}

/** As the search was before calls joined it, and is in `marketplace` mode. */
export const MARKETPLACE_LAYOUT: SearchLayout = {
  groups: MARKETPLACE_GROUPS,
  searchesCalls: false,
  callsFirst: false,
};

/**
 * What the top-bar search looks for, and in which order, by the deployment's
 * access mode. In `marketplace` mode there is no calls section
 * (`isCallsSectionVisible`), so nothing of it is searched or requested. In
 * `calls` mode call objects lead. In `both` they lead for a user whose roles
 * are all on calls, rounds and proposals, and follow for anyone working on
 * organisations, projects or resources.
 */
export const getSearchLayout = (
  user,
  mode = getServiceAccessMode(),
): SearchLayout => {
  if (mode === 'marketplace') {
    return MARKETPLACE_LAYOUT;
  }
  const callsFirst =
    mode === 'calls' ||
    (holdsRoleOn(user, CALL_SCOPE_TYPES) &&
      !holdsRoleOn(user, MARKETPLACE_SCOPE_TYPES));
  return {
    groups: callsFirst
      ? [...CALL_GROUPS, ...MARKETPLACE_GROUPS]
      : [...MARKETPLACE_GROUPS, ...CALL_GROUPS],
    searchesCalls: true,
    callsFirst,
  };
};

/** The search box's placeholder: what it looks for, first things first. */
export const getSearchPlaceholder = (layout: SearchLayout) => {
  if (!layout.searchesCalls) {
    return translate('Search...');
  }
  return layout.callsFirst
    ? translate('Search proposals, calls, reviews…')
    : translate('Search organizations, projects, resources, calls…');
};

export interface CallSearchItem {
  uuid: string;
  title: string;
  subtitle?: string;
  to: string;
  params: Record<string, string>;
}

/**
 * The organisation whose call-management pages show this call's work to the
 * user: the one their call manager or call organiser role is on. Undefined
 * for anyone else, staff included, who hold no such role and open the
 * proposal's own page, whose tabs lead on to the call team's.
 */
const callTeamCustomerUuid = (
  user,
  item: { call_uuid?: string; call_managing_organisation_uuid?: string },
): string | undefined =>
  user?.permissions?.find(
    (permission) =>
      (permission.role_name === RoleEnum.CALL_MANAGER &&
        permission.scope_uuid === item.call_uuid) ||
      (permission.scope_type === 'call_organizer' &&
        permission.scope_uuid === item.call_managing_organisation_uuid),
  )?.customer_uuid;

const joined = (...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(' · ');

/**
 * A proposal opens where the user works on it, as the lists do: the call
 * team on the call-manager page, anyone else (its applicants, a reviewer, an
 * offering team) on the proposal's own page. On its own team the user is
 * its applicant, even where they also manage the call.
 */
export const toProposalItem = (
  user,
  proposal: Pick<
    Proposal,
    | 'uuid'
    | 'name'
    | 'slug'
    | 'call_name'
    | 'call_uuid'
    | 'call_managing_organisation_uuid'
    | 'created_by_uuid'
  >,
): CallSearchItem => {
  const customerUuid =
    // Only the call team's view is asked: the offering teams' is not fetched.
    ownProposalViews(user, { ...proposal, offering_team_providers: [] })
      .callManager && !isOnProposalTeam(user, proposal)
      ? callTeamCustomerUuid(user, proposal)
      : undefined;
  return {
    uuid: proposal.uuid,
    title: proposal.name,
    subtitle: joined(proposal.slug, proposal.call_name),
    ...(customerUuid
      ? {
          to: 'call-management.proposal-details',
          params: { uuid: customerUuid, proposal_uuid: proposal.uuid },
        }
      : {
          to: 'proposals.manage-proposal',
          params: { proposal_uuid: proposal.uuid },
        }),
  };
};

/**
 * Those who manage calls search the calls they manage and open its
 * management page; everyone else searches the published calls.
 */
export const toCallItem = (
  call: Pick<
    ProtectedCall | PublicCall,
    'uuid' | 'name' | 'slug' | 'customer_name'
  >,
  managesCalls: boolean,
): CallSearchItem => ({
  uuid: call.uuid,
  title: call.name,
  subtitle: joined(call.slug, call.customer_name),
  to: managesCalls ? 'protected-call.main' : 'public-call.details',
  params: { call_uuid: call.uuid },
});

/**
 * A review opens on the review page for its reviewer, on the call-manager
 * proposal page for the call team, and on the proposal's page for its
 * applicants. It names the reviewer only as the list does: the server leaves
 * the name out where the user may not know it.
 */
export const toReviewItem = (
  user,
  review: Pick<
    ProposalReview,
    | 'uuid'
    | 'proposal_uuid'
    | 'proposal_name'
    | 'proposal_slug'
    | 'reviewer_uuid'
    | 'reviewer_full_name'
    | 'anonymous_reviewer_name'
    | 'call_uuid'
    | 'call_managing_organisation_uuid'
  >,
): CallSearchItem => {
  const base = {
    uuid: review.uuid,
    title: review.proposal_name,
    subtitle: joined(
      review.proposal_slug,
      review.reviewer_full_name || review.anonymous_reviewer_name,
    ),
  };
  if (user && review.reviewer_uuid === user.uuid) {
    return {
      ...base,
      to: 'proposal-review',
      params: { review_uuid: review.uuid },
    };
  }
  const customerUuid = callTeamCustomerUuid(user, review);
  if (customerUuid) {
    return {
      ...base,
      to: 'call-management.proposal-details',
      params: {
        uuid: customerUuid,
        proposal_uuid: review.proposal_uuid,
        review_uuid: review.uuid,
      },
    };
  }
  return {
    ...base,
    to: 'proposals.manage-proposal',
    params: { proposal_uuid: review.proposal_uuid, review_uuid: review.uuid },
  };
};

export interface GroupCounts {
  [group: string]: number | undefined;
}

/**
 * The tab a search opens on: the first group, in the layout's order, that
 * found something, or All results when none did.
 */
export const firstTabWithResults = (
  layout: SearchLayout,
  counts: GroupCounts,
): string => layout.groups.find((group) => counts[group] > 0) ?? 'all';
