// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  Customer,
  InfosystemStateEnum,
  InfosystemEnvironmentsListData,
  customersList,
} from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { AsyncSelectFilter, SelectFilter } from '@/table';

export const InfosystemStateOptions: InfosystemStateOption[] = [
  {
    label: translate('Active'),
    value: 'active',
  },
  {
    label: translate('Draft'),
    value: 'draft',
  },
  {
    label: translate('Retired'),
    value: 'retired',
  },
];
export interface InfosystemStateOption {
  label: string;
  value: InfosystemStateEnum;
}

export const InfosystemsFilter: FunctionComponent<{}> = () => (
  <>
    <AsyncSelectFilter
      title={translate('Organization')}
      name="customer_uuid"
      getValueLabel={(value: Customer) => value?.name}
      loadOptions={createLoadOptions(customersList, 'query')}
      defaultOptions
      getOptionValue={(option: Customer) => String(option.uuid || '')}
      getOptionLabel={(option: Customer) => String(option.name || '')}
      isClearable={true}
      placeholder={translate('Organization')}
    />
    <SelectFilter
      title={translate('State')}
      name="state"
      getValueLabel={(value: InfosystemStateOption) => value?.label}
      options={InfosystemStateOptions}
      getOptionValue={(option: InfosystemStateOption) => String(option.value)}
      getOptionLabel={(option: InfosystemStateOption) => option.label}
      isClearable={true}
      isMulti={true}
      placeholder={translate('State')}
    />
  </>
);

export const InfosystemsFilterFormId = 'InfosystemsFilter';

export interface InfosystemsFilterFormData {
  customer_uuid: Customer;
  state: InfosystemStateOption[];
}

type InfosystemsFilterQuery = InfosystemEnvironmentsListData['query'];

export const selectInfosystemsFilter = (
  values?: Partial<InfosystemsFilterFormData>,
): InfosystemsFilterQuery => {
  const filter: InfosystemsFilterQuery = {} as any;
  if (values) {
    if (values.customer_uuid) {
      filter.customer_uuid = values.customer_uuid.uuid;
    }
    if (values.state) {
      filter.state = values.state.map((v: any) => v.value);
    }
  }
  return filter;
};
