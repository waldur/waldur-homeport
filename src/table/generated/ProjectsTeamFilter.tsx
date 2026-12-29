// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import { ProjectsListData, User, usersList } from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { AsyncSelectFilter, SelectFilter, StringFilter } from '@/table';

export const ProjectsTeamFilter: FunctionComponent<ProjectsTeamFilterProps> = (
  props,
) => (
  <>
    <AsyncSelectFilter
      title={translate('User')}
      name="member"
      getValueLabel={(value: User) =>
        value?.full_name || value?.username || value?.email
      }
      loadOptions={createLoadOptions(usersList, 'full_name', {
        o: ['full_name'],
      })}
      defaultOptions
      getOptionValue={(option: User) => String(option.uuid || '')}
      getOptionLabel={(option: User) =>
        String(option.full_name || option.username || option.email || '')
      }
      isClearable={true}
      placeholder={translate('User')}
    />
    <SelectFilter
      title={translate('Role')}
      name="user_role"
      getValueLabel={(value: any) => value?.description}
      options={props.projectRoles}
      getOptionValue={(option) => String(option.name)}
      getOptionLabel={(option) => option.description}
      isClearable={true}
      placeholder={translate('Role')}
    />
    <StringFilter
      title={translate('Description')}
      name="description"
      placeholder={translate('Description')}
    />
  </>
);

export const ProjectsTeamFilterFormId = 'ProjectsTeamFilter';

interface ProjectsTeamFilterProps {
  projectRoles?: any[];
}

export interface ProjectsTeamFilterFormData {
  member: User;
  user_role: any;
  description: string;
}

type ProjectsTeamFilterQuery = ProjectsListData['query'];

export const selectProjectsTeamFilter = (
  values?: Partial<ProjectsTeamFilterFormData>,
): ProjectsTeamFilterQuery => {
  const filter: ProjectsTeamFilterQuery = {} as any;
  if (values) {
    if (values.member) {
      filter.user_uuid_with_active_role = values.member.uuid;
    }
    if (values.user_role) {
      filter.user_role = values.user_role.name;
    }
    if (values.description) {
      filter.description = values.description;
    }
  }
  return filter;
};
