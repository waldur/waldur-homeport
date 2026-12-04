import { useMemo } from 'react';
import { EventsListData } from 'waldur-js-client';

import { isEmpty } from '@/core/utils';
import { BaseEventsList } from '@/events/BaseEventsList';
import { eventPeriodFilter } from '@/events/eventPeriodFilter';
import {
  CustomerEventsFilter,
  CustomerEventsFilterFormId,
  selectCustomerEventsFilter,
} from '@/table/generated/CustomerEventsFilter';
import { useFilterValues } from '@/table/useFilterValues';
import { useCustomer } from '@/workspace/hooks';

export const CustomerEventsList = () => {
  const customer = useCustomer();
  const tableId = `customer-events-${customer.uuid}`;
  const values = useFilterValues(tableId);
  const userFilter = useMemo(
    () => selectCustomerEventsFilter(values),
    [values],
  );

  const filter = useMemo(() => {
    if (!customer) return undefined;
    const result: EventsListData['query'] = {
      ...userFilter,
      ...eventPeriodFilter(values),
      scope: customer.url,
    };
    if (isEmpty(userFilter.feature)) {
      result.feature = [
        'customers',
        'projects',
        'resources',
        // OpenStack resource events live in their own group, so the default
        // has to name both or this list silently drops them.
        'openstack_resources',
      ];
    }
    return result;
  }, [customer, userFilter, values]);

  if (!customer) return null;

  return (
    <BaseEventsList
      table={tableId}
      formId={CustomerEventsFilterFormId}
      filter={filter}
      filters={<CustomerEventsFilter />}
    />
  );
};
