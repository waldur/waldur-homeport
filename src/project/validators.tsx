import { validateProjectName as sharedValidateProjectName } from 'waldur-projects';

import { ENV } from '@/core/config';

// The project-name checks live in waldur-projects, with the create-project
// wizard; this one reads the portal's configuration.

export const validateProjectName = (value, props) =>
  sharedValidateProjectName(value, props, ENV);
