import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  CallWorkflowStep,
  ContractStateEnum,
  PanelAssignmentSummaryHolding,
  ExpertAvailability,
  Proposal,
  ProposalRoleAssignment,
  ProposalRoleCandidate,
} from 'waldur-js-client';

/**
 * How a domain panel chair picks a proposal's rapporteurs -- a lead and a
 * second -- from the experts of their panel, as the backend lets a peer
 * managing the roles in an assignment step (`proposal_permissions`
 * `may_move_lead`, `may_revoke_holder`): they add holders and make a lead
 * while the role has none, and change a pick of theirs only while it waits
 * for a call manager's approval. A pick that took effect is the call
 * manager's to change. The backend decides every request again; this only
 * says why a button is disabled before asking it.
 */

/** A panel the user chairs in one round (cut-off) of a call. */
export interface ChairedPanel {
  key: string;
  callUuid: string;
  callName: string;
  roundUuid: string;
  roundName: string;
  roundCutoffTime: string | null;
  panelUuid: string;
  panelName: string;
}

/**
 * The panels the user chairs, from their own availability rows
 * (`proposal-expert-availability/`): one per round whose results are not
 * out, with the panels they sit on in it, the chaired ones marked. A user
 * who chairs none gets an empty list.
 */
export const chairedPanels = (rows: ExpertAvailability[]): ChairedPanel[] =>
  rows.flatMap((row) =>
    row.panels
      .filter((panel) => panel.is_chair)
      .map((panel) => ({
        key: `${row.round_uuid}:${panel.uuid}`,
        callUuid: row.call_uuid,
        callName: row.call_name,
        roundUuid: row.round_uuid,
        roundName: row.round_name,
        roundCutoffTime: row.round_cutoff_time,
        panelUuid: panel.uuid,
        panelName: panel.name,
      })),
  );

type Holder = Pick<
  ProposalRoleAssignment,
  'uuid' | 'user_uuid' | 'user_full_name' | 'is_lead' | 'approval_state'
>;

/** Holders of a role now: neither revoked nor a rejected pick. */
export const isCurrentHolder = (
  assignment: Pick<
    ProposalRoleAssignment,
    'revoked_at' | 'is_active' | 'approval_state'
  >,
) =>
  !assignment.revoked_at &&
  assignment.is_active !== false &&
  assignment.approval_state !== 'rejected';

/**
 * A pick its chair may still change: one waiting for a call manager's
 * approval. The backend also checks that the chair made it.
 */
const isChangeable = (holder: Holder) => holder.approval_state === 'proposed';

/**
 * Why the backend would refuse the candidate whatever the slot, or
 * undefined. A chair learns that a recorded conflict rules a candidate out,
 * but not its type or evidence: those are for whoever oversees the call. A
 * conflict detected only when the pick is made is still refused then.
 */
export const candidateRefusal = (
  candidate: Pick<
    ProposalRoleCandidate,
    'has_recorded_conflict' | 'holds_other_role' | 'held_role_name'
  >,
): string | undefined => {
  if (candidate.has_recorded_conflict) {
    return translate('A conflict of interest is recorded with this proposal.');
  }
  if (candidate.holds_other_role) {
    return translate('Already {role} on this proposal.', {
      role: candidate.held_role_name ?? translate('an evaluator'),
    });
  }
  return undefined;
};

export type PickSlot = 'lead' | 'second';

/**
 * What picking a candidate for a slot takes, in order: a pick of the chair's
 * still waiting for approval withdrawn (`revoke`), then either the candidate
 * made the lead of the role they already hold (`setLead`) or assigned
 * (`assign`). Or why it cannot be done (`refusal`).
 */
export interface PickPlan {
  refusal?: string;
  revoke?: Holder;
  setLead?: Holder;
  assign?: { isLead: boolean };
}

const TAKEN_EFFECT = () =>
  translate('That pick has taken effect: only a call manager changes it now.');

export const planPick = ({
  candidate,
  slot,
  holders,
  maxHolders,
}: {
  candidate: Pick<
    ProposalRoleCandidate,
    'uuid' | 'has_recorded_conflict' | 'holds_other_role' | 'held_role_name'
  >;
  slot: PickSlot;
  /** The role's current holders on the proposal (`isCurrentHolder`). */
  holders: Holder[];
  /** How many may hold the role; null or undefined for no limit. */
  maxHolders: number | null | undefined;
}): PickPlan => {
  const refusal = candidateRefusal(candidate);
  if (refusal) return { refusal };
  const own = holders.find((holder) => holder.user_uuid === candidate.uuid);
  const lead = holders.find((holder) => holder.is_lead);
  const full = maxHolders != null && holders.length >= maxHolders;

  if (slot === 'lead') {
    if (own?.is_lead) return { refusal: translate('Already the lead.') };
    if (lead && !isChangeable(lead)) return { refusal: TAKEN_EFFECT() };
    if (own) return { revoke: lead, setLead: own };
    if (lead) return { revoke: lead, assign: { isLead: true } };
    if (!full) return { assign: { isLead: true } };
    const second = [...holders].reverse().find(isChangeable);
    return second
      ? { revoke: second, assign: { isLead: true } }
      : { refusal: TAKEN_EFFECT() };
  }

  if (own) {
    return {
      refusal: own.is_lead
        ? translate('Already the lead.')
        : translate('Already the second.'),
    };
  }
  if (!full) return { assign: { isLead: false } };
  const second = [...holders]
    .reverse()
    .find((holder) => !holder.is_lead && isChangeable(holder));
  return second
    ? { revoke: second, assign: { isLead: false } }
    : { refusal: TAKEN_EFFECT() };
};

export type PickStateVariant = 'success' | 'warning' | 'danger' | 'neutral';

/**
 * Where a pick stands, as far as the reader may know: a chair reads
 * whether it waits for approval or was rejected; whether the expert's
 * contract is signed and the conflict confirmed is for the holder and
 * those overseeing the call, and null for anyone else.
 */
export const pickState = (
  assignment: Pick<
    ProposalRoleAssignment,
    | 'approval_state'
    | 'revoked_at'
    | 'has_standing_conflict'
    | 'awaits_expert_contract'
    | 'awaits_coi_confirmation'
  >,
): { label: string; variant: PickStateVariant } => {
  if (assignment.approval_state === 'rejected') {
    return { label: translate('Rejected'), variant: 'danger' };
  }
  if (assignment.revoked_at) {
    return { label: translate('Withdrawn'), variant: 'neutral' };
  }
  if (assignment.approval_state === 'proposed') {
    return { label: translate('Waiting for approval'), variant: 'warning' };
  }
  if (assignment.has_standing_conflict) {
    return { label: translate('Conflict recorded'), variant: 'danger' };
  }
  if (assignment.awaits_expert_contract) {
    return { label: translate('No signed contract yet'), variant: 'warning' };
  }
  if (assignment.awaits_coi_confirmation) {
    return { label: translate('Confirming no conflict'), variant: 'warning' };
  }
  if (
    assignment.awaits_expert_contract === false &&
    assignment.awaits_coi_confirmation === false
  ) {
    return { label: translate('Has access'), variant: 'success' };
  }
  return { label: translate('Picked'), variant: 'success' };
};

/** The expert's contract for the cut-off, or undefined when none is required. */
export const contractLabel = (
  contractState: ContractStateEnum | undefined,
): { label: string; variant: PickStateVariant } | undefined => {
  switch (contractState) {
    case 'none':
      return { label: translate('No contract yet'), variant: 'warning' };
    case 'sent':
      return {
        label: translate('Contract not yet signed'),
        variant: 'warning',
      };
    case 'signed':
      return { label: translate('Contract signed'), variant: 'success' };
    default:
      return undefined;
  }
};

/**
 * Where a pick stands past the pick, from the panel's summary: waiting for
 * approval, then the expert's contract for the cut-off, then their report.
 * The summary gives the chair the contract's state only, never its terms.
 */
export const pickProgress = (
  holding: Pick<
    PanelAssignmentSummaryHolding,
    'approval_state' | 'report_state' | 'report_due_at'
  >,
  contractState: ContractStateEnum | undefined,
  now: Date = new Date(),
): { label: string; variant: PickStateVariant } => {
  if (holding.approval_state === 'proposed') {
    return { label: translate('Waiting for approval'), variant: 'warning' };
  }
  if (holding.report_state === 'submitted') {
    return { label: translate('Report submitted'), variant: 'success' };
  }
  if (holding.report_state === 'due') {
    if (!holding.report_due_at) {
      return { label: translate('Report due'), variant: 'warning' };
    }
    // Overdue is said in words, not by the badge's colour alone.
    const date = formatDate(holding.report_due_at);
    return new Date(holding.report_due_at) < now
      ? {
          label: translate('Report overdue since {date}', { date }),
          variant: 'danger',
        }
      : { label: translate('Report due {date}', { date }), variant: 'warning' };
  }
  return (
    contractLabel(contractState) ?? {
      label: translate('Picked'),
      variant: 'success',
    }
  );
};

/** "3 this cut-off (1 lead, 2 second)", the candidate's load in the round. */
export const workloadLabel = (
  candidate: Pick<
    ProposalRoleCandidate,
    'round_count' | 'round_lead_count' | 'round_second_count' | 'workload_limit'
  >,
) => {
  const counts = translate(
    '{count} this cut-off ({lead} lead, {second} second)',
    {
      count: candidate.round_count,
      lead: candidate.round_lead_count,
      second: candidate.round_second_count,
    },
  );
  return candidate.workload_limit != null
    ? translate('{counts}; limit {limit}', {
        counts,
        limit: candidate.workload_limit,
      })
    : counts;
};

/**
 * "Expertise match 72%": how well the candidate's reviewer profile matches
 * the proposal. The candidates come best match first; null when the
 * candidate has no reviewer profile that may be scored.
 */
export const expertiseMatchLabel = (
  candidate: Pick<ProposalRoleCandidate, 'expertise_match'>,
) =>
  candidate.expertise_match == null
    ? translate('Expertise not scored')
    : translate('Expertise match {percent}%', {
        percent: Math.round(candidate.expertise_match * 100),
      });

const sameUuid = (a: string, b: string) =>
  a.replace(/-/g, '').toLowerCase() === b.replace(/-/g, '').toLowerCase();

/**
 * The keys of the call's assignment steps that pick holders of one of
 * `roleUuids` -- the rapporteur assignment: the backend lists a role's
 * candidates and takes picks only while the proposal stands at one.
 */
export const pickingStepKeys = (
  steps: Pick<CallWorkflowStep, 'key' | 'kind' | 'assigns_roles'>[],
  roleUuids: string[],
): Set<string> =>
  new Set(
    steps
      .filter(
        (step) =>
          step.kind === 'assignment' &&
          (step.assigns_roles ?? []).some((assigned) =>
            roleUuids.some((uuid) => sameUuid(assigned, uuid)),
          ),
      )
      .map((step) => step.key),
  );

/** Proposals whose evaluators are still picked. */
const EVALUATED_STATES = ['submitted', 'in_review'];

/**
 * Why the proposal's rapporteurs cannot be picked now, or undefined: it is
 * no longer evaluated, or it is not at a step that picks them. Without the
 * step keys (the call's steps not read) only the state is checked, and the
 * backend says the rest.
 */
export const pickingRefusal = (
  proposal: Pick<Proposal, 'state' | 'workflow_step'>,
  stepKeys: Set<string> | undefined,
): string | undefined => {
  if (!EVALUATED_STATES.includes(proposal.state)) {
    return translate('The proposal is no longer being evaluated.');
  }
  if (
    stepKeys &&
    !(proposal.workflow_step && stepKeys.has(proposal.workflow_step))
  ) {
    return translate(
      'Rapporteurs are picked while the proposal is at its rapporteur assignment step.',
    );
  }
  return undefined;
};

type Rejection = Pick<
  ProposalRoleAssignment,
  | 'uuid'
  | 'role_uuid'
  | 'user_uuid'
  | 'approval_state'
  | 'approval_decided_at'
  | 'revoked_at'
  | 'is_active'
  | 'created'
>;

const decidedAt = (row: Rejection) =>
  row.approval_decided_at ?? row.revoked_at ?? row.created ?? '';

/**
 * The rejected picks of a role still worth telling the chair about: the
 * latest per expert, and none for an expert who holds the role again since.
 * `history` is the proposal's assignments, revoked ones included.
 */
export const openRejections = <T extends Rejection>(
  history: T[],
  roleUuid: string,
): T[] => {
  const ofRole = history.filter((row) => row.role_uuid === roleUuid);
  const holding = new Set(
    ofRole.filter(isCurrentHolder).map((row) => row.user_uuid),
  );
  const latest = new Map<string, T>();
  for (const row of ofRole) {
    if (row.approval_state !== 'rejected' || holding.has(row.user_uuid)) {
      continue;
    }
    const seen = latest.get(row.user_uuid);
    if (!seen || decidedAt(row) > decidedAt(seen)) {
      latest.set(row.user_uuid, row);
    }
  }
  return [...latest.values()];
};
