import {
  MyTask,
  ProposalRoleAssignment,
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';
import { ownApproval } from 'waldur-proposals';

/** One report the expert writes on the proposal, or will. */
export type ReportEntry =
  | {
      /** The expert's contribution to a started step: a form, or its record. */
      kind: 'contribution';
      step: ProposalWorkflowStepInstance;
      contribution: StepContribution;
    }
  | {
      /** Another expert's report the user is asked to approve, or did. */
      kind: 'approval';
      step: ProposalWorkflowStepInstance;
      contribution: StepContribution;
    }
  | {
      /**
       * A started step the expert writes, with no contribution of theirs
       * yet: their role came, or made them its lead, after the step had
       * started. The backend makes their slot with the first answer saved,
       * or the submission, as the portal's form does.
       */
      kind: 'open';
      step: ProposalWorkflowStepInstance;
    }
  | {
      /**
       * A step the expert's role will write once it starts, such as the
       * lead rapporteur's consolidated report while the individual reports
       * are still being written.
       */
      kind: 'waiting';
      step: ProposalWorkflowStepInstance;
    };

/** Contributions taken off the step's work by the call team or lapsed. */
const GONE: ReadonlyArray<StepContribution['status']> = [
  'withdrawn',
  'expired',
];

/** The contribution's states the expert can still act on. */
export const OPEN_CONTRIBUTION: ReadonlyArray<StepContribution['status']> = [
  'pending',
  'accepted',
];

/** A UUID as the API writes it, with or without dashes. */
export const sameUuid = (a?: string | null, b?: string | null) =>
  Boolean(a && b) &&
  a.replace(/-/g, '').toLowerCase() === b.replace(/-/g, '').toLowerCase();

/** Whether the contribution is the user's: given to them, or handed to them. */
export const isOwn = (contribution: StepContribution, userUuid: string) =>
  sameUuid(contribution.contributor_uuid, userUuid) ||
  sameUuid(contribution.delegate_uuid, userUuid);

/**
 * Whether a step not started yet will be the user's to write: its
 * contributors are the holders of one of the user's evaluator roles, and of
 * a lead-only step (the consolidated report), only the lead. The second
 * rapporteur therefore never gets the consolidated report.
 */
const willWrite = (
  step: ProposalWorkflowStepInstance,
  roles: ProposalRoleAssignment[],
) =>
  roles.some(
    (role) =>
      sameUuid(role.role_uuid, step.contributor_proposal_role_uuid) &&
      (!step.contributors_lead_only || role.is_lead),
  );

/** The slot a task about one names (`contribution:<slot>`), if it does. */
export const taskContributionUuid = (task: Pick<MyTask, 'key'>) =>
  task.key.startsWith('contribution:')
    ? task.key.slice('contribution:'.length)
    : undefined;

/**
 * Whether the user's task list asks them to contribute to the step on the
 * proposal as a whole: the backend's word that it opens their slot on
 * demand, which also covers the contributors a call role, rather than a
 * proposal role, names. That is the step's own `contribute` task (keyed
 * `step:<step>:contribute`), or a task to contribute to a slot new to the
 * page: one made since the contributions were read, by an upload to the
 * blank form, say. A task about a slot the contributions hold, or that the
 * user held earlier (``heldSlots``), is stale: a slot just handed back
 * leaves one behind until the tasks are read again.
 */
const isAskedToWrite = (
  step: ProposalWorkflowStepInstance,
  tasks: MyTask[],
  contributions: StepContribution[],
  heldSlots: ReadonlySet<string>,
) =>
  tasks.some((task) => {
    if (
      task.needed !== 'contribute' ||
      task.offering_uuid ||
      !sameUuid(task.call_step_uuid, step.call_step_uuid)
    ) {
      return false;
    }
    if (task.key.startsWith('step:')) return true;
    const slot = taskContributionUuid(task);
    return Boolean(
      slot &&
      !contributions.some((item) => sameUuid(item.uuid, slot)) &&
      ![...heldSlots].some((held) => sameUuid(held, slot)),
    );
  });

/**
 * The reports the user writes on the proposal, in the workflow's order: one
 * for each contribution the user holds (the backend makes one per
 * contributor when the step starts, so a lead-only step has none for anyone
 * else; one handed to them is another), the one still open first; each
 * started step they write without one yet, as their role came after it
 * started; and each step not started yet that the user's roles will write.
 *
 * A review's slot is the review's: it is written and submitted as the
 * review, in the portal, and a step where the user holds one opens no blank
 * report either. A contribution the call team withdrew, or that lapsed with
 * the role, is no report of the user's any more, and opens no new one.
 *
 * ``allowOpen`` is false while the contributions read may be wrong (their
 * last read failed): a slot they hold would otherwise show as a blank form.
 */
export const myReportSteps = ({
  steps,
  contributions,
  roles,
  userUuid,
  tasks = [],
  allowOpen = true,
  heldSlots = new Set(),
}: {
  steps: ProposalWorkflowStepInstance[];
  contributions: StepContribution[];
  roles: ProposalRoleAssignment[];
  userUuid: string;
  /** The user's tasks on the proposal. */
  tasks?: MyTask[];
  allowOpen?: boolean;
  /** The slots the user held on the page earlier, handed back since, say. */
  heldSlots?: ReadonlySet<string>;
}): ReportEntry[] =>
  steps
    // An offering's assessment is its team's work, in the Provider call desk.
    .filter((step) => !step.per_requested_offering)
    .flatMap((step): ReportEntry[] => {
      const mine = contributions.filter(
        (contribution) =>
          sameUuid(contribution.proposal_step_uuid, step.uuid) &&
          isOwn(contribution, userUuid),
      );
      const own = mine.filter(
        (contribution) =>
          !contribution.review_uuid && !GONE.includes(contribution.status),
      );
      const toApprove = contributions
        .filter(
          (contribution) =>
            sameUuid(contribution.proposal_step_uuid, step.uuid) &&
            contribution.status === 'submitted' &&
            Boolean(ownApproval(contribution)),
        )
        .map((contribution): ReportEntry => ({
          kind: 'approval',
          step,
          contribution,
        }));
      if (own.length) {
        // The ones still open first: they are the ones the user acts on.
        const open = own.filter((item) =>
          OPEN_CONTRIBUTION.includes(item.status),
        );
        const written = (items: StepContribution[]) =>
          items.map((contribution): ReportEntry => ({
            kind: 'contribution',
            step,
            contribution,
          }));
        // Someone else may lead since: their report is the one to approve,
        // and the user's earlier one stays readable below it.
        return [
          ...written(open),
          ...toApprove,
          ...written(own.filter((item) => !open.includes(item))),
        ];
      }
      if (toApprove.length) {
        return toApprove;
      }
      if (
        allowOpen &&
        step.status === 'active' &&
        !mine.length &&
        (willWrite(step, roles) ||
          isAskedToWrite(step, tasks, contributions, heldSlots))
      ) {
        return [{ kind: 'open', step }];
      }
      if (step.status === 'pending' && willWrite(step, roles)) {
        return [{ kind: 'waiting', step }];
      }
      return [];
    });

/** What tells a report apart from the others on the panel. */
export const entryKey = (entry: ReportEntry) =>
  entry.kind === 'contribution'
    ? `contribution:${entry.contribution.uuid}`
    : entry.kind === 'approval'
      ? `approval:${entry.contribution.uuid}`
      : `${entry.kind}:${entry.step.uuid}`;

/**
 * The id of a report's card, which a task's link names: the step's call
 * step, and the contribution where the report has one.
 */
export const reportCardId = (
  callStepUuid: string,
  contributionUuid?: string,
) =>
  contributionUuid
    ? `report-${callStepUuid}-${contributionUuid}`
    : `report-${callStepUuid}`;
