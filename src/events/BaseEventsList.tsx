import { FunctionComponent, useMemo } from 'react';
import { eventsList } from 'waldur-js-client';

import { formatDateTime } from '@/core/dateUtils';
import eventsRegistry from '@/events/registry';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { DASH_ESCAPE_CODE } from '@/table/constants';
import Table from '@/table/Table';
import { TableOptionsType, TableProps } from '@/table/types';
import { useTable } from '@/table/useTable';

import { ExpandableEventDetails } from './ExpandableEventDetails';

const EventDateField = ({ row }) => <>{formatDateTime(row.created)}</>;

type BaseEventsListProps = Partial<TableProps> & {
  initialFilters?: TableOptionsType['initialFilters'];
};

export const BaseEventsList: FunctionComponent<BaseEventsListProps> = ({
  filter,
  table,
  title,
  hasActionBar = true,
  initialFilters,
  ...rest
}) => {
  const options = useMemo(
    () => ({
      table: table || 'events',
      filter,
      fetchData: createFetcher(eventsList),
      queryField: 'message',
      initialFilters,
    }),
    [table, filter, initialFilters],
  );
  const props = useTable(options);

  return (
    <Table
      columns={[
        {
          title: translate('Message'),
          render: ({ row }) => eventsRegistry.formatEvent(row),
          export: 'message',
          // Messages are sentences: wrap them instead of cutting them short.
          ellipsis: false,
          className: 'whitespace-normal wrap-anywhere min-w-56 py-2',
        },
        {
          title: translate('User'),
          render: ({ row }) =>
            row.context.user_full_name ||
            row.context.user_username || <>&mdash;</>,
          export: (row) =>
            row.context.user_full_name ||
            row.context.user_username ||
            DASH_ESCAPE_CODE,
          keys: ['context'],
          filter: 'user',
        },
        {
          title: translate('Timestamp'),
          render: EventDateField,
          orderField: 'created',
          export: 'created',
        },
      ]}
      hasQuery={true}
      hasActionBar={hasActionBar}
      title={title || translate('Events')}
      verboseName={translate('events')}
      enableExport={true}
      expandableRow={ExpandableEventDetails}
      {...props}
      {...rest}
    />
  );
};
