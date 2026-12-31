import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  MyTask,
  Proposal,
  ProposalRoleAssignment,
  RequestedResource,
} from 'waldur-js-client';
import {
  CallNameRow,
  getFieldLabel,
  ProjectDurationRow,
  RequestedFromOffering,
  RoundDeadlineRow,
  RoundReferenceRow,
  ScienceFieldsRow,
  SubmittedRow,
  useCallFieldLabels,
  useProjectDuration,
} from 'waldur-proposals';
import { PropertyList } from 'waldur-ui';

import { describeRole } from '../roleLabel';

/** The user's part on the proposal: "Lead rapporteur", "Panel chair (lead)". */
export const describeRoles = (roles: ProposalRoleAssignment[]) =>
  roles.map(describeRole).join(', ');

/** "Individual report due 10 May 2027", for each open task with a deadline. */
export const describeDueTasks = (tasks: MyTask[]) => [
  // Once each: two reports of one step due the same day are one deadline.
  ...new Set(
    tasks
      .filter((task) => task.due_at)
      .map((task) =>
        translate('{task} due {date}', {
          task: task.step_name || task.needed_label,
          date: formatDate(task.due_at),
        }),
      ),
  ),
];

/** The requests, an offering each with what is asked of it. */
const groupByOffering = (rows: RequestedResource[]) => {
  const groups = new Map<
    string,
    { key: string; name: string; rows: RequestedResource[] }
  >();
  for (const row of rows) {
    const offering = row.requested_offering;
    const key = offering?.uuid ?? row.uuid;
    const group = groups.get(key) ?? {
      key,
      name: offering?.offering_name || row.call_resource_template_name,
      rows: [],
    };
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups.values()];
};

/**
 * What the proposal is and what it asks, with the user's part on it and
 * when their work on it is due. Only what the API returns for the user is
 * shown: the applicant's identity follows the call's disclosure setting.
 */
export const SummaryTab = ({
  proposal,
  roles,
  tasks,
  requested,
}: {
  proposal: Proposal;
  roles: ProposalRoleAssignment[];
  tasks: MyTask[];
  requested: RequestedResource[];
}) => {
  const labels = useCallFieldLabels(proposal.call_uuid);
  const due = describeDueTasks(tasks);
  const duration = useProjectDuration(proposal);
  const offerings = groupByOffering(requested);
  return (
    <div className="flex flex-col gap-6">
      <PropertyList variant="summary" termWidth="md">
        <CallNameRow name={proposal.call_name} />
        <RoundDeadlineRow round={proposal.round} />
        <RoundReferenceRow name={proposal.round?.name} />
        <SubmittedRow proposal={proposal} />
        <ProjectDurationRow
          duration={duration}
          chosen={Boolean(proposal.requested_duration_months)}
        />
        <ScienceFieldsRow proposal={proposal} labels={labels} />
        <PropertyList.Item
          label={getFieldLabel('panel', labels)}
          value={proposal.panel_name}
        />
        <PropertyList.Item
          label={translate('Evaluation track')}
          value={proposal.evaluation_track_name}
        />
        <PropertyList.Item
          label={translate('Your role')}
          value={roles.length ? describeRoles(roles) : null}
        />
        <PropertyList.Item
          label={translate('Your deadlines')}
          value={
            due.length ? (
              <ul className="m-0 list-none p-0">
                {due.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null
          }
        />
        <PropertyList.Item
          label={translate('Requested resources')}
          value={
            offerings.length ? (
              <div className="flex flex-col gap-2">
                {offerings.map((offering) => (
                  <RequestedFromOffering
                    key={offering.key}
                    offeringName={offering.name}
                    requested={offering.rows}
                  />
                ))}
              </div>
            ) : null
          }
        />
      </PropertyList>
      {proposal.project_summary ? (
        <section aria-label={getFieldLabel('project_summary', labels)}>
          <h5 className="mb-2">{getFieldLabel('project_summary', labels)}</h5>
          <p className="mb-0 whitespace-pre-line">{proposal.project_summary}</p>
        </section>
      ) : null}
    </div>
  );
};
