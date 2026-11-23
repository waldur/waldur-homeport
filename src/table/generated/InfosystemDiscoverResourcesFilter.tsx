// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  MarketplaceCategory,
  MarketplaceResourcesListData,
  Project,
  marketplaceCategoriesList,
  projectsList,
} from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { AsyncSelectFilter } from '@/table';

export const InfosystemDiscoverResourcesFilter: FunctionComponent<
  InfosystemDiscoverResourcesFilterProps
> = (props) => (
  <>
    <AsyncSelectFilter
      title={translate('Project')}
      name="project"
      getValueLabel={(value: Project) => value?.name}
      loadOptions={createLoadOptions(projectsList, 'query', {
        customer: props.organizationUuid,
      })}
      defaultOptions
      getOptionValue={(option: Project) => String(option.uuid || '')}
      getOptionLabel={(option: Project) => String(option.name || '')}
      isClearable={true}
      placeholder={translate('Project')}
    />
    <AsyncSelectFilter
      title={translate('Category')}
      name="category"
      getValueLabel={(value: MarketplaceCategory) => value?.title}
      loadOptions={createLoadOptions(marketplaceCategoriesList, 'title')}
      defaultOptions
      getOptionValue={(option: MarketplaceCategory) =>
        String(option.uuid || '')
      }
      getOptionLabel={(option: MarketplaceCategory) =>
        String(option.title || '')
      }
      isClearable={true}
      placeholder={translate('Category')}
    />
  </>
);

export const InfosystemDiscoverResourcesFilterFormId =
  'InfosystemDiscoverResourcesFilter';

interface InfosystemDiscoverResourcesFilterProps {
  organizationUuid?: any;
}

export interface InfosystemDiscoverResourcesFilterFormData {
  project: Project;
  category: MarketplaceCategory;
}

type InfosystemDiscoverResourcesFilterQuery =
  MarketplaceResourcesListData['query'];

export const selectInfosystemDiscoverResourcesFilter = (
  values?: Partial<InfosystemDiscoverResourcesFilterFormData>,
): InfosystemDiscoverResourcesFilterQuery => {
  const filter: InfosystemDiscoverResourcesFilterQuery = {} as any;
  if (values) {
    if (values.project) {
      filter.project_uuid = values.project.uuid;
    }
    if (values.category) {
      filter.category_uuid = values.category.uuid;
    }
  }
  return filter;
};
