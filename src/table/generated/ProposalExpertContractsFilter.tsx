// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  ProposalExpertContractsListData,
  ProtectedRound,
  proposalProtectedCallsRoundsList,
} from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { AsyncSelectFilter, SelectFilter } from '@/table';

export const HasAccessOptions: HasAccessOption[] = [
  {
    label: translate('No access'),
    value: false,
  },
  {
    label: translate('Has access'),
    value: true,
  },
];
export interface HasAccessOption {
  label: string;
  value: boolean;
}

export const IsSignedOptions: IsSignedOption[] = [
  {
    label: translate('Pending signature'),
    value: false,
  },
  {
    label: translate('Signed'),
    value: true,
  },
];
export interface IsSignedOption {
  label: string;
  value: boolean;
}

export const ProposalExpertContractsFilter: FunctionComponent<
  ProposalExpertContractsFilterProps
> = (props) => (
  <>
    <AsyncSelectFilter
      title={translate('Round')}
      name="round"
      getValueLabel={(value: ProtectedRound) => value?.name}
      loadOptions={createLoadOptions(
        proposalProtectedCallsRoundsList,
        null as any,
        {},
        { uuid: props.call.uuid },
      )}
      defaultOptions
      getOptionValue={(option: ProtectedRound) => String(option.uuid || '')}
      getOptionLabel={(option: ProtectedRound) => String(option.name || '')}
      isClearable={true}
      placeholder={translate('Round')}
    />
    <SelectFilter
      title={translate('Signature')}
      name="is_signed"
      getValueLabel={(value: IsSignedOption) => value?.label}
      options={IsSignedOptions}
      getOptionValue={(option: IsSignedOption) => String(option.value)}
      getOptionLabel={(option: IsSignedOption) => option.label}
      isClearable={true}
      placeholder={translate('Signature')}
    />
    <SelectFilter
      title={translate('Access')}
      name="has_access"
      getValueLabel={(value: HasAccessOption) => value?.label}
      options={HasAccessOptions}
      getOptionValue={(option: HasAccessOption) => String(option.value)}
      getOptionLabel={(option: HasAccessOption) => option.label}
      isClearable={true}
      placeholder={translate('Access')}
    />
  </>
);

export const ProposalExpertContractsFilterFormId =
  'ProposalExpertContractsFilter';

interface ProposalExpertContractsFilterProps {
  call?: any;
}

export interface ProposalExpertContractsFilterFormData {
  round: ProtectedRound;
  is_signed: IsSignedOption;
  has_access: HasAccessOption;
}

type ProposalExpertContractsFilterQuery =
  ProposalExpertContractsListData['query'];

export const selectProposalExpertContractsFilter = (
  values?: Partial<ProposalExpertContractsFilterFormData>,
): ProposalExpertContractsFilterQuery => {
  const filter: ProposalExpertContractsFilterQuery = {} as any;
  if (values) {
    if (values.round) {
      filter.round_uuid = values.round.uuid;
    }
    if (values.is_signed) {
      filter.is_signed = values.is_signed.value;
    }
    if (values.has_access) {
      filter.has_access = values.has_access.value;
    }
  }
  return filter;
};
