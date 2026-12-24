import type { MyTask } from 'waldur-js-client';

/**
 * The work a call's expert does on a proposal: a report or assessment to
 * write, a review, a step they complete. Other open tasks either have a group
 * of their own in the expert's task list (a conflict to confirm, an
 * invitation or an assignment to answer) or are not an expert's at all (the
 * applicant's response, the call team's decisions).
 */
export const EXPERT_REPORT_NEEDS: ReadonlyArray<MyTask['needed']> = [
  'contribute',
  // A report handed to the expert, to take over or hand back.
  'accept_delegation',
  // A report another expert wrote, to approve or return.
  'approve',
  'review',
  'complete',
  'write_round_report',
];

/** The tasks the expert's own groups answer, so the report list leaves out. */
export const EXPERT_GROUPED_NEEDS: ReadonlyArray<MyTask['needed']> = [
  'confirm_no_coi',
  'answer_assignment',
  'answer_invitation',
];

/**
 * The views of a proposal that are a team's, not the expert's own: a task
 * the user holds as the call's or an offering's team opens on that team's
 * page in the portal, so it is the portal's work, not a report here.
 */
const TEAM_VIEWS: ReadonlyArray<MyTask['view']> = [
  'call_team',
  'offering_team',
];

type ClassifiedTask = Pick<MyTask, 'needed'> & Partial<Pick<MyTask, 'view'>>;

export const isReportTask = (task: ClassifiedTask) =>
  EXPERT_REPORT_NEEDS.includes(task.needed) &&
  !TEAM_VIEWS.includes(task.view ?? null);

/** A task neither a report nor one of the expert's groups: done elsewhere. */
export const isOtherTask = (task: ClassifiedTask) =>
  !isReportTask(task) && !EXPERT_GROUPED_NEEDS.includes(task.needed);

/** Where an item sits: its call, and the cut-off (round) when it has one. */
export interface CallPlace {
  callUuid?: string | null;
  callName?: string | null;
  roundUuid?: string | null;
  roundName?: string | null;
}

export interface CallGroup<T> {
  /** The call's uuid and the round's, for a React key. */
  key: string;
  callName: string;
  roundName: string | null;
  items: T[];
}

/**
 * `items` grouped by call and cut-off, in the order each group first appears,
 * the items keeping their order within it. An item without a round groups
 * with the call's others that have none, apart from those of each round.
 */
export const groupByCall = <T>(
  items: T[],
  placeOf: (item: T) => CallPlace,
): CallGroup<T>[] => {
  const groups = new Map<string, CallGroup<T>>();
  for (const item of items) {
    const place = placeOf(item);
    const key = `${place.callUuid ?? place.callName ?? ''}/${place.roundUuid ?? place.roundName ?? ''}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        callName: place.callName ?? '',
        roundName: place.roundName || null,
        items: [],
      };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()];
};
