import { FC } from 'react';
import { RoleDetails } from 'waldur-js-client';

import { FilteredEventsButton } from '@/events/FilteredEventsButton';

/** What changed in the role itself; its grants are in the scope's own log. */
export const RoleHistoryButton: FC<{ row: RoleDetails }> = ({ row }) => (
  <FilteredEventsButton filter={{ role_uuid: row.uuid }} asDropdownItem />
);
