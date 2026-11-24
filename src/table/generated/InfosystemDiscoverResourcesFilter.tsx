// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  MarketplaceCategory,
  MarketplaceResourcesListData,
  Project,
  PublicOfferingDetails,
  ResourceState,
  marketplaceCategoriesList,
  marketplacePublicOfferingsList,
  projectsList,
} from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { AsyncSelectFilter, SelectFilter } from '@/table';

export const ResourceStateOptions: ResourceStateOption[] = [
  {
    label: translate('Erred'),
    value: 'Erred',
  },
  {
    label: translate('OK'),
    value: 'OK',
  },
  {
    label: translate('Terminating'),
    value: 'Terminating',
  },
  {
    label: translate('Updating'),
    value: 'Updating',
  },
];
export interface ResourceStateOption {
  label: string;
  value: ResourceState;
}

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
      title={translate('Offering')}
      name="offering"
      getValueLabel={(value: PublicOfferingDetails) => value?.name}
      loadOptions={createLoadOptions(marketplacePublicOfferingsList, 'query', {
        allowed_customer_uuid: props.organizationUuid,
      })}
      defaultOptions
      getOptionValue={(option: PublicOfferingDetails) =>
        String(option.uuid || '')
      }
      getOptionLabel={(option: PublicOfferingDetails) =>
        String(option.name || '')
      }
      isClearable={true}
      isMulti={true}
      placeholder={translate('Offering')}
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
    <SelectFilter
      title={translate('State')}
      name="state"
      getValueLabel={(value: ResourceStateOption) => value?.label}
      options={ResourceStateOptions}
      getOptionValue={(option: ResourceStateOption) => String(option.value)}
      getOptionLabel={(option: ResourceStateOption) => option.label}
      isClearable={true}
      isMulti={true}
      placeholder={translate('State')}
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
  offering: PublicOfferingDetails[];
  category: MarketplaceCategory;
  state: ResourceStateOption[];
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
    if (values.offering) {
      filter.offering_uuid = values.offering.map((v: any) => v.uuid);
    }
    if (values.category) {
      filter.category_uuid = values.category.uuid;
    }
    if (values.state) {
      filter.state = values.state.map((v: any) => v.value);
    }
  }
  return filter;
};
