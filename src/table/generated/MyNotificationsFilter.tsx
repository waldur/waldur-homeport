// This file is auto-generated. Do not edit manually.

import { FunctionComponent } from 'react';
import {
  MyNotificationSectionEnum,
  MyNotificationsListData,
  NotificationDeliveryStatusEnum,
} from 'waldur-js-client';

import { translate } from '@/i18n';
import { SelectFilter } from '@/table';

export const MyNotificationSectionOptions: MyNotificationSectionOption[] = [
  {
    label: translate('Bookings'),
    value: 'booking',
  },
  {
    label: translate('General'),
    value: 'core',
  },
  {
    label: translate('Feedback'),
    value: 'feedback',
  },
  {
    label: translate('Invoices'),
    value: 'invoices',
  },
  {
    label: translate('Orders'),
    value: 'marketplace',
  },
  {
    label: translate('Policies'),
    value: 'marketplace_policy',
  },
  {
    label: translate('Remote offerings'),
    value: 'marketplace_remote',
  },
  {
    label: translate('Chat'),
    value: 'matrix_chat',
  },
  {
    label: translate('Onboarding'),
    value: 'onboarding',
  },
  {
    label: translate('OpenPortal'),
    value: 'openportal',
  },
  {
    label: translate('Proposals'),
    value: 'proposal',
  },
  {
    label: translate('Projects'),
    value: 'structure',
  },
  {
    label: translate('Support'),
    value: 'support',
  },
  {
    label: translate('User actions'),
    value: 'user_actions',
  },
  {
    label: translate('Invitations'),
    value: 'users',
  },
];
export interface MyNotificationSectionOption {
  label: string;
  value: MyNotificationSectionEnum;
}

export const NotificationDeliveryStatusOptions: NotificationDeliveryStatusOption[] =
  [
    {
      label: translate('Not sent'),
      value: 'disabled',
    },
    {
      label: translate('Failed'),
      value: 'failed',
    },
    {
      label: translate('Sent'),
      value: 'sent',
    },
  ];
export interface NotificationDeliveryStatusOption {
  label: string;
  value: NotificationDeliveryStatusEnum;
}

export const MyNotificationsFilter: FunctionComponent<{}> = () => (
  <>
    <SelectFilter
      title={translate('Kind')}
      name="section"
      getValueLabel={(value: MyNotificationSectionOption) => value?.label}
      options={MyNotificationSectionOptions}
      getOptionValue={(option: MyNotificationSectionOption) =>
        String(option.value)
      }
      getOptionLabel={(option: MyNotificationSectionOption) => option.label}
      isClearable={true}
      isMulti={true}
      placeholder={translate('Any kind')}
    />
    <SelectFilter
      title={translate('Delivery')}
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
      placeholder={translate('Any delivery')}
    />
  </>
);

export const MyNotificationsFilterFormId = 'MyNotificationsFilter';

export interface MyNotificationsFilterFormData {
  section: MyNotificationSectionOption[];
  status: NotificationDeliveryStatusOption[];
}

type MyNotificationsFilterQuery = MyNotificationsListData['query'];

export const selectMyNotificationsFilter = (
  values?: Partial<MyNotificationsFilterFormData>,
): MyNotificationsFilterQuery => {
  const filter: MyNotificationsFilterQuery = {} as any;
  if (values) {
    if (values.section) {
      filter.section = values.section.map((v: any) => v.value);
    }
    if (values.status) {
      filter.status = values.status.map((v: any) => v.value);
    }
  }
  return filter;
};
