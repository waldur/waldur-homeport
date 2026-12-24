import { FC } from 'react';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import Table from '@/table/Table';
import { useRowsTable } from '@/table/useRowsTable';

import { HISTORY, MockHistoryEntry } from './mockData';

const HistoryExpandableRow: FC<{ row: MockHistoryEntry }> = ({ row }) => (
  <PropertyList>
    <PropertyItem
      label={translate('Confirmed')}
      value={propVal.list(row.confirmed)}
    />
    <PropertyItem
      label={translate('Removed')}
      value={propVal.list(row.removed)}
    />
  </PropertyList>
);

/** Team → Membership review: who confirmed and removed whom, by whom, when. */
export const MembershipReviewHistoryMock: FC = () => {
  const tableProps = useRowsTable<MockHistoryEntry>(
    'membership-review-history-mock',
    HISTORY,
    HISTORY,
  );
  return (
    <Table<MockHistoryEntry>
      {...tableProps}
      title={translate('Membership review history')}
      verboseName={translate('reviews')}
      hideRefresh
      minHeight="auto"
      placeholderHasRetry={false}
      expandableRow={HistoryExpandableRow}
      columns={[
        {
          title: translate('Completed'),
          render: ({ row }) => (
            <span className="text-primary">{formatDate(row.completed)}</span>
          ),
        },
        {
          title: translate('Reviewer'),
          render: ({ row }) => <>{row.reviewer}</>,
        },
        {
          title: translate('Confirmed'),
          render: ({ row }) => <>{row.confirmed.length}</>,
        },
        {
          title: translate('Removed'),
          render: ({ row }) => <>{row.removed.length}</>,
        },
      ]}
    />
  );
};
