import { FC, useMemo } from 'react';

import { ENV } from '@/core/config';
import { translate } from '@/i18n';
import { OrganizationFilter } from '@/marketplace/orders/OrganizationFilter';
import { Role } from '@/permissions/types';
import { AsyncSelectFilter, SelectFilter } from '@/table';

import {
  formatRoleScopeOption,
  loadRoleScopeOptions,
  RoleScopeOption,
} from './roleScopeLoader';
import {
  getRoleFilterOptions,
  getRoleOptionGroups,
  getUserStatusFilterOptions,
} from './utils';

import './UserFilter.scss';

const roleLabel = (role: Role) => role?.description || role?.name;

export const UserFilter: FC = () => {
  const roleOptions = useMemo(() => getRoleOptionGroups(ENV.roles), []);
  return (
    <>
      {/* Use the backend key as the field name so this global staff list does
          not pick up the workspace organization context (?organization=...). */}
      <OrganizationFilter name="customer_uuid" />
      <SelectFilter
        name="grant_role"
        title={translate('Role')}
        instantApply={false}
        className="Select"
        placeholder={translate('Select roles')}
        options={roleOptions}
        getOptionValue={(role: Role) => role.uuid}
        getOptionLabel={roleLabel}
        getValueLabel={roleLabel}
        noUpdateOnBlur={true}
        isClearable={true}
        isMulti
      />
      <AsyncSelectFilter
        name="role_scope"
        title={translate('Scope')}
        placeholder={translate(
          'Search calls, organizations, projects, proposals, offerings...',
        )}
        loadOptions={loadRoleScopeOptions}
        getOptionValue={(option: RoleScopeOption) =>
          `${option.scope_type}:${option.uuid}`
        }
        getOptionLabel={formatRoleScopeOption}
        badgeValue={formatRoleScopeOption}
        isClearable={true}
      />
      <SelectFilter
        name="role"
        title={translate('Staff or support')}
        instantApply={false}
        className="Select"
        placeholder={translate('Select staff or support')}
        options={getRoleFilterOptions()}
        noUpdateOnBlur={true}
        isClearable={true}
        isMulti
      />
      <SelectFilter
        name="is_active"
        title={translate('Status')}
        badgeValue={(value) =>
          getUserStatusFilterOptions().find((op) => op.value === value)?.label
        }
        ellipsis={false}
        className="Select"
        placeholder={translate('Select status')}
        options={getUserStatusFilterOptions()}
        noUpdateOnBlur={true}
        simpleValue={true}
        isClearable={true}
      />
    </>
  );
};
