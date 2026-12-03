import {
  checkProjectNameRegex as sharedCheckProjectNameRegex,
  getProjectNameRestrictionHint as sharedGetProjectNameRestrictionHint,
  validateProjectName as sharedValidateProjectName,
} from 'waldur-projects';

import { ENV } from '@/core/config';

// The project-name checks live in waldur-projects, with the create-project
// wizard; these read the portal's configuration.

/** A hint for the configured project-name pattern, or undefined when no
 * restriction is set. Shown as a tooltip on the project name field. */
export const getProjectNameRestrictionHint = () =>
  sharedGetProjectNameRestrictionHint(ENV);

/** The backend's PROJECT_NAME_REGEX check, for immediate feedback. A
 * proposal name becomes part of a project name, so the proposal form holds
 * it to this same pattern. */
export const checkProjectNameRegex = (value: string) =>
  sharedCheckProjectNameRegex(value, ENV);

export const validateProjectName = (value, props) =>
  sharedValidateProjectName(value, props, ENV);
