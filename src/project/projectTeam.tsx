import { ProjectTeamMember } from 'waldur-js-client';

import { formatRole } from '@/permissions/utils';
import { DASH_ESCAPE_CODE } from '@/table/constants';

interface TeamPerson {
  name: string;
  email: string;
  roles: string[];
}

/** One entry per person, with every role they hold on the project. */
const groupTeam = (team: ProjectTeamMember[]): TeamPerson[] => {
  const people = new Map<string, TeamPerson>();
  for (const member of team) {
    const person = people.get(member.user_uuid) ?? {
      name: member.user_full_name || member.user_email || member.user_username,
      email: member.user_email,
      roles: [],
    };
    person.roles.push(formatRole(member.role_name, 'project'));
    people.set(member.user_uuid, person);
  }
  return [...people.values()];
};

/** How many people are on the team; null when the viewer may not see it. */
export const countProjectMembers = (team?: ProjectTeamMember[] | null) =>
  team ? groupTeam(team).length : null;

/** The whole team as one line of an export, with emails. */
export const exportProjectTeam = (team?: ProjectTeamMember[] | null) =>
  groupTeam(team ?? [])
    .map(({ name, email, roles }) => {
      const person = email && name !== email ? `${name} <${email}>` : name;
      return `${person} (${roles.join(', ')})`;
    })
    .join('; ');

/** The number of people on the team; a dash when the viewer may not see it. */
export const ProjectMembersCount = ({
  team,
}: {
  team?: ProjectTeamMember[] | null;
}) => <>{countProjectMembers(team) ?? DASH_ESCAPE_CODE}</>;
