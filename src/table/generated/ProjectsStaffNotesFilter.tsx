// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import { ProjectsListData } from 'waldur-js-client';

import { translate } from '@/i18n';
import { StringFilter } from '@/table';

export const ProjectsStaffNotesFilter: FunctionComponent<{}> = () => (
  <StringFilter
    title={translate('Staff notes')}
    name="staff_notes"
    placeholder={translate('Staff notes')}
  />
);

export const ProjectsStaffNotesFilterFormId = 'ProjectsStaffNotesFilter';

export interface ProjectsStaffNotesFilterFormData {
  staff_notes: string;
}

type ProjectsStaffNotesFilterQuery = ProjectsListData['query'];

export const selectProjectsStaffNotesFilter = (
  values?: Partial<ProjectsStaffNotesFilterFormData>,
): ProjectsStaffNotesFilterQuery => {
  const filter: ProjectsStaffNotesFilterQuery = {} as any;
  if (values) {
    if (values.staff_notes) {
      filter.staff_notes = values.staff_notes;
    }
  }
  return filter;
};
