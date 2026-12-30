import { formatRoleType } from 'waldur-projects';

import { RoleType } from './types';

const TYPES: RoleType[] = [
  'customer',
  'project',
  'offering',
  'call',
  'proposal',
  'infosystem',
  'service_provider',
  'call_organizer',
  'global',
];

export const ROLE_TYPES = TYPES.map((value) => ({
  value,
  label: formatRoleType(value),
}));
