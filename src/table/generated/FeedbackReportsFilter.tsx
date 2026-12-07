// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  Customer,
  FeedbackCollector,
  FeedbackReportStateEnum,
  FeedbackReportsListData,
  SentimentEnum,
  User,
  customersList,
  feedbackCollectorsList,
  usersList,
} from 'waldur-js-client';

import { createLoadOptions } from '@/form/select/createLoadOptions';
import { translate } from '@/i18n';
import {
  AsyncSelectFilter,
  BooleanFilter,
  DateRangeFilter,
  SelectFilter,
  StringFilter,
} from '@/table';

export const FeedbackReportStateOptions: FeedbackReportStateOption[] = [
  {
    label: translate('Done'),
    value: 'done',
  },
  {
    label: translate('Duplicate'),
    value: 'duplicate',
  },
  {
    label: translate('New'),
    value: 'new',
  },
  {
    label: translate('Planned'),
    value: 'planned',
  },
  {
    label: translate('Triaged'),
    value: 'triaged',
  },
  {
    label: translate('Wont fix'),
    value: 'wont_fix',
  },
];
export interface FeedbackReportStateOption {
  label: string;
  value: FeedbackReportStateEnum;
}

export const SentimentOptions: SentimentOption[] = [
  {
    label: translate('Idea'),
    value: 'idea',
  },
  {
    label: translate('Negative'),
    value: 'negative',
  },
  {
    label: translate('Positive'),
    value: 'positive',
  },
];
export interface SentimentOption {
  label: string;
  value: SentimentEnum;
}

const formatRangeBadge = (value?: {
  min?: number | string;
  max?: number | string;
}) => {
  if (!value) return '';
  if (value.min != null && value.max != null)
    return `${value.min} – ${value.max}`;
  if (value.min != null) return `≥ ${value.min}`;
  if (value.max != null) return `≤ ${value.max}`;
  return '';
};

export const FeedbackReportsFilter: FunctionComponent<
  FeedbackReportsFilterProps
> = (props) => (
  <>
    <SelectFilter
      title={translate('State')}
      name="state"
      getValueLabel={(value: FeedbackReportStateOption) => value?.label}
      options={FeedbackReportStateOptions}
      getOptionValue={(option: FeedbackReportStateOption) =>
        String(option.value)
      }
      getOptionLabel={(option: FeedbackReportStateOption) => option.label}
      isClearable={true}
      isMulti={true}
      placeholder={translate('State')}
    />
    <SelectFilter
      title={translate('Sentiment')}
      name="sentiment"
      getValueLabel={(value: SentimentOption) => value?.label}
      options={SentimentOptions}
      getOptionValue={(option: SentimentOption) => String(option.value)}
      getOptionLabel={(option: SentimentOption) => option.label}
      isClearable={true}
      isMulti={true}
      placeholder={translate('Sentiment')}
    />
    <AsyncSelectFilter
      title={translate('Collector')}
      name="collector"
      getValueLabel={(value: FeedbackCollector) => value?.name}
      loadOptions={createLoadOptions(feedbackCollectorsList, 'name')}
      defaultOptions
      getOptionValue={(option: FeedbackCollector) => String(option.uuid || '')}
      getOptionLabel={(option: FeedbackCollector) => String(option.name || '')}
      isClearable={true}
      placeholder={translate('Collector')}
    />
    <AsyncSelectFilter
      title={translate('Organization')}
      name="customer"
      getValueLabel={(value: Customer) => value?.name}
      loadOptions={createLoadOptions(customersList, 'query')}
      defaultOptions
      getOptionValue={(option: Customer) => String(option.uuid || '')}
      getOptionLabel={(option: Customer) => String(option.name || '')}
      isClearable={true}
      placeholder={translate('Organization')}
    />
    <AsyncSelectFilter
      title={translate('Assignee')}
      name="assignee"
      getValueLabel={(value: User) =>
        value?.full_name || value?.username || value?.email
      }
      loadOptions={createLoadOptions(usersList, 'query')}
      defaultOptions
      getOptionValue={(option: User) => String(option.uuid || '')}
      getOptionLabel={(option: User) =>
        String(option.full_name || option.username || option.email || '')
      }
      isClearable={true}
      placeholder={translate('Assignee')}
    />
    <StringFilter
      title={translate('Tag')}
      name="tag"
      placeholder={translate('Tag')}
    />
    <StringFilter
      title={translate('Page')}
      name="route_name"
      placeholder={translate('Page')}
    />
    <DateRangeFilter
      title={translate('Sent')}
      name="created_range"
      badgeValue={formatRangeBadge}
      placeholder={translate('Sent')}
    />
    <BooleanFilter
      title={translate('Has screenshot')}
      name="has_screenshot"
      badgeValue={(value) =>
        value ? translate('Has screenshot') : translate('All')
      }
      ellipsis={false}
      parse={(v) => v || undefined}
    />
    <SelectFilter
      title={translate('Micro-app')}
      name="micro_app"
      getValueLabel={(value: any) => value?.label}
      options={props.microApps}
      isClearable={true}
      placeholder={translate('Micro-app')}
    />
  </>
);

export const FeedbackReportsFilterFormId = 'FeedbackReportsFilter';

interface FeedbackReportsFilterProps {
  microApps?: any[];
}

export interface FeedbackReportsFilterFormData {
  state: FeedbackReportStateOption[];
  sentiment: SentimentOption[];
  collector: FeedbackCollector;
  customer: Customer;
  assignee: User;
  tag: string;
  route_name: string;
  created_range: { min?: string; max?: string };
  has_screenshot: boolean;
  micro_app: any;
}

type FeedbackReportsFilterQuery = FeedbackReportsListData['query'];

export const selectFeedbackReportsFilter = (
  values?: Partial<FeedbackReportsFilterFormData>,
): FeedbackReportsFilterQuery => {
  const filter: FeedbackReportsFilterQuery = {} as any;
  if (values) {
    if (values.state) {
      filter.state = values.state.map((v: any) => v.value);
    }
    if (values.sentiment) {
      filter.sentiment = values.sentiment.map((v: any) => v.value);
    }
    if (values.collector) {
      filter.collector_uuid = values.collector.uuid;
    }
    if (values.customer) {
      filter.customer_uuid = values.customer.uuid;
    }
    if (values.assignee) {
      filter.assignee_uuid = values.assignee.uuid;
    }
    if (values.tag) {
      filter.tag = values.tag;
    }
    if (values.route_name) {
      filter.route_name = values.route_name;
    }
    if (values.created_range?.min != null) {
      filter.created_after = values.created_range.min;
    }
    if (values.created_range?.max != null) {
      filter.created_before = values.created_range.max;
    }
    if (values.has_screenshot) {
      filter.has_screenshot = values.has_screenshot;
    }
    if (values.micro_app) {
      filter.micro_app = values.micro_app.value;
    }
  }
  return filter;
};
