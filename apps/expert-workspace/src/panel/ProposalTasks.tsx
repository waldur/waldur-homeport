import { formatDate, translate } from 'waldur-i18n-runtime';
import { MyTask } from 'waldur-js-client';
import { isReportTask } from 'waldur-proposals';
import { Badge, TextLink } from 'waldur-ui';

import { isWrittenHere, reportTaskUrl } from '../links';
import { taskContributionUuid } from '../report/reportSteps';
import { reportHref } from '../router';

/** A UUID as the API writes it, with or without dashes, as one key. */
const uuidKey = (uuid: string) => uuid.replace(/-/g, '').toLowerCase();

/**
 * The user's own reports on each proposal, by the proposal's UUID: what a
 * chair still owes the panel's proposals, such as the final feedback after
 * the Super Panel meeting. A task the user holds for a call's or an
 * offering's team is not theirs to write as an expert, and stays out.
 */
export const reportTasksByProposal = (tasks: MyTask[]) => {
  const byProposal = new Map<string, MyTask[]>();
  for (const task of tasks) {
    if (!task.proposal_uuid || !isReportTask(task)) continue;
    const key = uuidKey(task.proposal_uuid);
    byProposal.set(key, [...(byProposal.get(key) ?? []), task]);
  }
  return {
    get: (proposalUuid: string) => byProposal.get(uuidKey(proposalUuid)) ?? [],
  };
};

/** Where the task is written: beside the proposal here, or in the portal. */
const taskHref = (task: MyTask) =>
  isWrittenHere(task)
    ? reportHref(
        task.proposal_uuid,
        task.call_step_uuid,
        taskContributionUuid(task),
      )
    : reportTaskUrl(task);

/** The user's open reports on one of the panel's proposals, with a link. */
export const ProposalTasks = ({ tasks }: { tasks: MyTask[] }) =>
  tasks.length ? (
    <ul
      className="m-0 flex list-none flex-col gap-1 p-0 text-sm"
      aria-label={translate('Your tasks')}
    >
      {tasks.map((task) => {
        const href = taskHref(task);
        const label = [task.needed_label, task.step_name]
          .filter(Boolean)
          .join(' · ');
        return (
          <li
            key={task.key}
            className="flex flex-wrap items-center gap-2"
            data-testid="panel-proposal-task"
          >
            {href ? (
              <TextLink to={href}>{label}</TextLink>
            ) : (
              <span className="text-primary">{label}</span>
            )}
            {task.due_at ? (
              <span className="text-quaternary">
                {translate('Due {date}', { date: formatDate(task.due_at) })}
              </span>
            ) : null}
            {task.is_overdue ? (
              <Badge variant="danger" size="sm" shape="pill">
                {translate('Overdue')}
              </Badge>
            ) : null}
          </li>
        );
      })}
    </ul>
  ) : null;
