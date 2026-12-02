// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  Customer,
  InvoiceStateEnum,
  InvoicesListData,
  customersList,
} from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { AsyncSelectFilter, SelectFilter } from '@/table';

export const InvoiceStateOptions: InvoiceStateOption[] = [
  {
    label: translate('Canceled'),
    value: 'canceled',
  },
  {
    label: translate('Created'),
    value: 'created',
  },
  {
    label: translate('Paid'),
    value: 'paid',
  },
  {
    label: translate('Pending'),
    value: 'pending',
  },
  {
    label: translate('Pending finalization'),
    value: 'pending_finalization',
  },
];
export interface InvoiceStateOption {
  label: string;
  value: InvoiceStateEnum;
}

export const SupportInvoicesFilter: FunctionComponent<{}> = () => (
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
      getValueLabel={(value: InvoiceStateOption) => value?.label}
      options={InvoiceStateOptions}
      getOptionValue={(option: InvoiceStateOption) => String(option.value)}
      getOptionLabel={(option: InvoiceStateOption) => option.label}
      isClearable={true}
      isMulti={true}
      placeholder={translate('State')}
    />
  </>
);

export const SupportInvoicesFilterFormId = 'SupportInvoicesFilter';

export interface SupportInvoicesFilterFormData {
  customer_uuid: Customer;
  state: InvoiceStateOption[];
}

type SupportInvoicesFilterQuery = InvoicesListData['query'];

export const selectSupportInvoicesFilter = (
  values?: Partial<SupportInvoicesFilterFormData>,
): SupportInvoicesFilterQuery => {
  const filter: SupportInvoicesFilterQuery = {} as any;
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
