import { InviteProject, InviteRole, InviteRow } from 'waldur-projects';

import { EmailRolePairs } from './BulkUpload';

interface ImportContext {
  roles: InviteRole[];
  /** For a line that names no role. */
  defaultRole?: InviteRole | null;
  /** For a line that names no project. */
  defaultProject?: InviteProject | null;
  /** Where a line's project is looked up; without them every line gets the
   * default one. */
  projects?: InviteProject[];
}

/** The dialog's rows for the lines of an imported file. A name nobody knows
 * leaves the role, or the project, empty for the inviter to pick. */
export const getImportedRows = (
  items: EmailRolePairs,
  { roles, defaultRole, defaultProject, projects }: ImportContext,
): Partial<InviteRow>[] =>
  items.map((item) => {
    if (item.role === '') {
      return { email: item.email, role_project: null };
    }
    const roleName = item.role?.toLocaleLowerCase();
    const role = roleName
      ? roles.find(
          ({ name, description }) =>
            name.toLocaleLowerCase() === roleName ||
            description?.toLocaleLowerCase() === roleName,
        )
      : defaultRole;
    const projectName = item.project?.toLocaleLowerCase();
    const project =
      projectName && projects
        ? projects.find(
            ({ name, uuid }) =>
              name.toLocaleLowerCase() === projectName ||
              uuid.toLocaleLowerCase() === projectName,
          )
        : defaultProject;
    return { email: item.email, role_project: { role, project } };
  });
