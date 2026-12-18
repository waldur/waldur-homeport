// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  CallRoundsSentEmailsListData,
  NotificationDeliveryStatusEnum,
  Proposal,
  proposalProposalsList,
} from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import { AsyncSelectFilter, SelectFilter } from '@/table';

export const NotificationDeliveryStatusOptions: NotificationDeliveryStatusOption[] =
  [
    {
      label: translate('Switched off'),
      value: 'disabled',
    },
    {
      label: translate('Failed'),
      value: 'failed',
    },
    {
      label: translate('Opted out'),
      value: 'opted_out',
    },
    {
      label: translate('Handed over'),
      value: 'sent',
    },
  ];
export interface NotificationDeliveryStatusOption {
  label: string;
  value: NotificationDeliveryStatusEnum;
}

export const CallRoundsSentEmailsFilter: FunctionComponent<
  CallRoundsSentEmailsFilterProps
> = (props) => (
  <>
    <SelectFilter
      title={translate('Mail')}
      name="trigger"
      getValueLabel={(value: any) => value?.label}
      options={props.triggerOptions}
      isClearable={true}
      isMulti={true}
      placeholder={translate('Mail')}
    />
    <SelectFilter
      title={translate('Status')}
      name="status"
      getValueLabel={(value: NotificationDeliveryStatusOption) => value?.label}
      options={NotificationDeliveryStatusOptions}
      getOptionValue={(option: NotificationDeliveryStatusOption) =>
        String(option.value)
      }
      getOptionLabel={(option: NotificationDeliveryStatusOption) =>
        option.label
      }
      isClearable={true}
      isMulti={true}
      placeholder={translate('Status')}
    />
    <AsyncSelectFilter
      title={translate('Proposal')}
      name="proposal"
      getValueLabel={(value: Proposal) => value?.name}
      loadOptions={createLoadOptions(proposalProposalsList, 'query', {
        round_uuid: props.roundUuid,
      })}
      defaultOptions
      getOptionValue={(option: Proposal) => String(option.uuid || '')}
      getOptionLabel={(option: Proposal) => String(option.name || '')}
      isClearable={true}
      placeholder={translate('Proposal')}
    />
  </>
);

export const CallRoundsSentEmailsFilterFormId = 'CallRoundsSentEmailsFilter';

interface CallRoundsSentEmailsFilterProps {
  roundUuid?: any;
  triggerOptions?: any[];
}

export interface CallRoundsSentEmailsFilterFormData {
  trigger: any[];
  status: NotificationDeliveryStatusOption[];
  proposal: Proposal;
}

type CallRoundsSentEmailsFilterQuery = CallRoundsSentEmailsListData['query'];

export const selectCallRoundsSentEmailsFilter = (
  values?: Partial<CallRoundsSentEmailsFilterFormData>,
): CallRoundsSentEmailsFilterQuery => {
  const filter: CallRoundsSentEmailsFilterQuery = {} as any;
  if (values) {
    if (values.trigger) {
      filter.trigger = values.trigger.map((v: any) => v.value);
    }
    if (values.status) {
      filter.status = values.status.map((v: any) => v.value);
    }
    if (values.proposal) {
      filter.proposal_uuid = values.proposal.uuid;
    }
  }
  return filter;
};
