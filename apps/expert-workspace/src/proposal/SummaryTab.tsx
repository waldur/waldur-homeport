import { formatDate, translate } from 'waldur-i18n-runtime';
import {
  MyTask,
  Proposal,
  ProposalRoleAssignment,
  RequestedResource,
} from 'waldur-js-client';
import { RequestedFromOffering } from 'waldur-proposals';
import { formatDateValue, PropertyList } from 'waldur-ui';

/**
 * The user's part on the proposal: "Lead rapporteur", "Panel chair (lead)".
 * Whether the role is already the lead's is read from its key, which the
 * call gives in no language, not from its name, which may be in any.
 */
export const describeRoles = (roles: ProposalRoleAssignment[]) =>
  roles
    .map((role) =>
      role.is_lead && !/(^|_)lead(_|$)/.test(role.role_key ?? '')
        ? translate('{role} (lead)', { role: role.role_name })
        : role.role_name,
    )
    .join(', ');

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
  const due = describeDueTasks(tasks);
  const offerings = groupByOffering(requested);
  return (
    <div className="flex flex-col gap-6">
      <PropertyList variant="summary" termWidth="md">
        <PropertyList.Item
          label={translate('Call')}
          value={proposal.call_name}
        />
        <PropertyList.Item
          label={translate('Cut-off')}
          value={
            proposal.round
              ? proposal.round.cutoff_time
                ? new Date(proposal.round.cutoff_time) > new Date()
                  ? translate('{round}, closes {date}', {
                      round: proposal.round.name,
                      date: formatDate(proposal.round.cutoff_time),
                    })
                  : translate('{round}, closed {date}', {
                      round: proposal.round.name,
                      date: formatDate(proposal.round.cutoff_time),
                    })
                : proposal.round.name
              : null
          }
        />
        <PropertyList.Item
          label={translate('Submitted')}
          value={formatDateValue(proposal.submitted_at)}
        />
        <PropertyList.Item
          label={translate('Duration')}
          value={
            proposal.requested_duration_months === 1
              ? translate('1 month')
              : proposal.requested_duration_months
                ? translate('{count} months', {
                    count: proposal.requested_duration_months,
                  })
                : null
          }
        />
        <PropertyList.Item
          label={translate('Science fields')}
          value={
            proposal.science_fields?.length
              ? proposal.science_fields
                  .map((field) => `${field.sub_domain_name} ${field.share}%`)
                  .join('; ')
              : null
          }
        />
        <PropertyList.Item
          label={translate('Panel')}
          value={proposal.panel_name}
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
        <section aria-label={translate('Summary')}>
          <h5 className="mb-2">{translate('Summary')}</h5>
          <p className="mb-0 whitespace-pre-line">{proposal.project_summary}</p>
        </section>
      ) : null}
    </div>
  );
};
