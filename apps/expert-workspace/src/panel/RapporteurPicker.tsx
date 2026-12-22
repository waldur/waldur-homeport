import { CrownSimpleIcon, UserPlusIcon } from '@phosphor-icons/react';
import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { translate } from 'waldur-i18n-runtime';
import {
  CallProposalRole,
  ProposalRoleAssignment,
  ProposalRoleCandidate,
} from 'waldur-js-client';
import { QueryState } from 'waldur-layout';
import { formatErrorResponse } from 'waldur-notifications';
import {
  executePickPlan,
  expertiseMatchLabel,
  isCurrentHolder,
  openRejections,
  PickSlot,
  pickState,
  planPick,
  workloadLabel,
} from 'waldur-proposals';
import { useCurrentUser, useManagedMutation } from 'waldur-shell';
import { Badge, BaseButton } from 'waldur-ui';

import { EXPERT_WORKSPACE_QUERY_KEY } from '../queries';

import {
  usePanelMemberRoles,
  useProposalRoleHistory,
  useRoleCandidates,
} from './queries';

const ALL_QUERIES = [{ queryKey: [EXPERT_WORKSPACE_QUERY_KEY] }];

/** The picks of one role on one proposal: one runs at a time. */
const pickMutationKey = (proposalUuid: string, roleUuid: string) => [
  EXPERT_WORKSPACE_QUERY_KEY,
  'pick',
  proposalUuid,
  roleUuid,
];

const PickStateBadge = ({
  assignment,
}: {
  assignment: Parameters<typeof pickState>[0];
}) => {
  const state = pickState(assignment);
  return (
    <Badge variant={state.variant} size="sm" shape="pill" tone="outline">
      {state.label}
    </Badge>
  );
};

/** One button: picks the candidate for the slot, as `planPick` says. */
const PickButton = ({
  proposalUuid,
  role,
  candidate,
  holders,
  slot,
  busy,
}: {
  proposalUuid: string;
  role: CallProposalRole;
  candidate: ProposalRoleCandidate;
  holders: ProposalRoleAssignment[];
  slot: PickSlot;
  /** Another pick of the role is being saved. */
  busy: boolean;
}) => {
  const plan = planPick({
    candidate,
    slot,
    holders,
    maxHolders: role.max_holders,
  });
  const name = candidate.full_name || candidate.username;
  const queryClient = useQueryClient();
  const { mutate, isPending } = useManagedMutation<unknown, unknown, void>({
    mutationKey: pickMutationKey(proposalUuid, role.uuid),
    mutationFn: () =>
      executePickPlan({
        proposalUuid,
        roleUuid: role.uuid,
        candidateUuid: candidate.uuid,
        plan,
      }),
    confirmation: plan.revoke
      ? {
          title: translate('Change the pick'),
          body: translate(
            'Your pick of {old} is withdrawn and {name} is picked in their place.',
            { old: plan.revoke.user_full_name, name },
          ),
          options: { positiveButton: translate('Change') },
        }
      : undefined,
    invalidateQueries: ALL_QUERIES,
    closeModal: false,
    successMessage:
      slot === 'lead'
        ? translate('{name} is picked as the lead.', { name })
        : translate('{name} is picked as the second.', { name }),
    errorMessage: translate('Unable to pick {name}.', { name }),
    // A pick refused after the earlier one was withdrawn changes the holders
    // all the same: read them again, or the next try plans on stale ones.
    onError: () => {
      ALL_QUERIES.forEach((filters) => queryClient.invalidateQueries(filters));
    },
  });
  return (
    <BaseButton
      label={
        role.allows_lead
          ? slot === 'lead'
            ? translate('Lead')
            : translate('Second')
          : translate('Pick')
      }
      iconNode={
        slot === 'lead' ? (
          <CrownSimpleIcon weight="bold" />
        ) : (
          <UserPlusIcon weight="bold" />
        )
      }
      variant={slot === 'lead' ? 'primary' : 'secondary'}
      size="sm"
      pending={isPending}
      disabled={Boolean(plan.refusal) || (busy && !isPending)}
      disabledReason={
        plan.refusal ??
        (busy ? translate('Another pick is being saved.') : undefined)
      }
      onClick={() => mutate()}
      data-testid={`pick-${slot}-${candidate.uuid}`}
    />
  );
};

const availabilityBadge = (candidate: ProposalRoleCandidate) => {
  if (candidate.availability === 'available') {
    return (
      <Badge variant="success" size="sm" shape="pill" tone="outline">
        {translate('Available')}
      </Badge>
    );
  }
  if (candidate.availability === 'unavailable') {
    return (
      <Badge variant="danger" size="sm" shape="pill" tone="outline">
        {translate('Not available')}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" size="sm" shape="pill" tone="outline">
      {translate('No answer')}
    </Badge>
  );
};

const CandidateRow = ({
  proposalUuid,
  role,
  candidate,
  holders,
  busy,
}: {
  proposalUuid: string;
  role: CallProposalRole;
  candidate: ProposalRoleCandidate;
  holders: ProposalRoleAssignment[];
  busy: boolean;
}) => {
  // Why neither slot can take the candidate, shown in the row and not only
  // on the disabled buttons.
  const leadPlan = planPick({
    candidate,
    slot: 'lead',
    holders,
    maxHolders: role.max_holders,
  });
  const secondPlan = planPick({
    candidate,
    slot: 'second',
    holders,
    maxHolders: role.max_holders,
  });
  const blocked = (!role.allows_lead || leadPlan.refusal) && secondPlan.refusal;
  const reason = role.allows_lead
    ? leadPlan.refusal === secondPlan.refusal
      ? secondPlan.refusal
      : null
    : secondPlan.refusal;
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3 last:border-b-0"
      data-testid="candidate"
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2 font-medium text-primary">
          {candidate.full_name || candidate.username}
          {availabilityBadge(candidate)}
          {candidate.workload_warning ? (
            <Badge variant="warning" size="sm" shape="pill">
              {translate('At the workload limit')}
            </Badge>
          ) : null}
        </span>
        <span className="text-sm text-quaternary">
          {workloadLabel(candidate)}
        </span>
        <span className="text-sm text-quaternary">
          {expertiseMatchLabel(candidate)}
        </span>
        {blocked && reason ? (
          <span className="text-sm text-danger" data-testid="candidate-refusal">
            {reason}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {role.allows_lead ? (
          <PickButton
            proposalUuid={proposalUuid}
            role={role}
            candidate={candidate}
            holders={holders}
            slot="lead"
            busy={busy}
          />
        ) : null}
        <PickButton
          proposalUuid={proposalUuid}
          role={role}
          candidate={candidate}
          holders={holders}
          slot="second"
          busy={busy}
        />
      </div>
    </li>
  );
};

/** A rejected pick, with the call managers' reason when they gave one. */
const rejectionText = (row: ProposalRoleAssignment, own: boolean) => {
  const values = { name: row.user_full_name, reason: row.approval_reason };
  if (own) {
    return row.approval_reason
      ? translate('Your pick of {name} was rejected: {reason}', values)
      : translate('Your pick of {name} was rejected.', values);
  }
  return row.approval_reason
    ? translate('The pick of {name} was rejected: {reason}', values)
    : translate('The pick of {name} was rejected.', values);
};

/** The picks of one role on the proposal, and the experts to pick from. */
const RolePicker = ({
  proposalUuid,
  role,
  history,
}: {
  proposalUuid: string;
  role: CallProposalRole;
  history: ProposalRoleAssignment[];
}) => {
  const candidates = useRoleCandidates(proposalUuid, role.uuid);
  // While one pick is saved, the others wait: each plans on the holders read
  // before it.
  const busy =
    useIsMutating({ mutationKey: pickMutationKey(proposalUuid, role.uuid) }) >
    0;
  const ofRole = history.filter((row) => row.role_uuid === role.uuid);
  const holders = ofRole
    .filter(isCurrentHolder)
    // The lead first.
    .sort((a, b) => Number(b.is_lead) - Number(a.is_lead));
  const rejected = openRejections(history, role.uuid);
  // The assignment names who made a pick by name only.
  const userName = useCurrentUser()?.fullName;
  return (
    <div className="flex flex-col gap-3" data-testid={`role-${role.uuid}`}>
      <h4 className="m-0 text-sm font-semibold text-tertiary">{role.name}</h4>
      {holders.length ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {holders.map((holder) => (
            <li
              key={holder.uuid}
              className="flex flex-wrap items-center gap-2"
              data-testid="holder"
            >
              <span className="text-primary">{holder.user_full_name}</span>
              {role.allows_lead ? (
                <Badge
                  variant={holder.is_lead ? 'primary' : 'neutral'}
                  size="sm"
                  shape="pill"
                >
                  {holder.is_lead ? translate('Lead') : translate('Second')}
                </Badge>
              ) : null}
              <PickStateBadge assignment={holder} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-sm text-quaternary">
          {translate('Nobody is picked yet.')}
        </p>
      )}
      {rejected.map((row) => (
        <p
          key={row.uuid}
          className="m-0 text-sm text-danger"
          data-testid="rejected-pick"
        >
          {rejectionText(row, row.assigned_by_full_name === userName)}
        </p>
      ))}
      <QueryState
        query={{
          isLoading: candidates.isLoading,
          isError: candidates.isLoadingError,
          refetch: candidates.refetch,
        }}
        errorTitle={translate('Could not load the experts to pick from')}
        errorMessage={
          candidates.error ? formatErrorResponse(candidates.error) : undefined
        }
        isEmpty={!candidates.data?.length}
        empty={
          <p className="m-0 text-sm text-quaternary">
            {translate(
              'No expert of the panel can be picked: none is a member, or none is available for this cut-off.',
            )}
          </p>
        }
      >
        {() => (
          <ul className="m-0 flex list-none flex-col p-0">
            {(candidates.data ?? []).map((candidate) => (
              <CandidateRow
                key={candidate.uuid}
                proposalUuid={proposalUuid}
                role={role}
                candidate={candidate}
                holders={holders}
                busy={busy}
              />
            ))}
          </ul>
        )}
      </QueryState>
    </div>
  );
};

/**
 * Picking one proposal's rapporteurs: for each of the call's roles held by
 * the panel's members, who holds it and where each pick stands, any pick
 * of the chair's the call managers rejected with their reason, and the
 * panel's experts with their load in the cut-off.
 */
export const RapporteurPicker = ({
  proposalUuid,
  callUuid,
}: {
  proposalUuid: string;
  callUuid: string;
}) => {
  const roles = usePanelMemberRoles(callUuid);
  const history = useProposalRoleHistory(proposalUuid);
  return (
    <QueryState
      query={{
        isLoading: roles.isLoading || history.isLoading,
        isError: roles.isLoadingError || history.isLoadingError,
        refetch: () => Promise.all([roles.refetch(), history.refetch()]),
      }}
      errorTitle={translate('Could not load the rapporteurs of this proposal')}
      errorMessage={
        roles.error || history.error
          ? formatErrorResponse(roles.error ?? history.error)
          : undefined
      }
      isEmpty={!roles.data?.length}
      empty={
        <p className="m-0 text-sm text-quaternary">
          {translate("The call has no role for its panels' members to hold.")}
        </p>
      }
    >
      {() => (
        <div className="flex flex-col gap-5">
          {(roles.data ?? []).map((role) => (
            <RolePicker
              key={role.uuid}
              proposalUuid={proposalUuid}
              role={role}
              history={history.data ?? []}
            />
          ))}
        </div>
      )}
    </QueryState>
  );
};
