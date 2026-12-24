import { FC } from 'react';

import { Badge, BaseButton } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { translate } from '@/i18n';
import Table from '@/table/Table';
import { useRowsTable } from '@/table/useRowsTable';

import { DUE_REVIEWS, MockDueReview } from './mockData';

/** Profile → Membership reviews: every review due for this user, overdue first. */
export const MyMembershipReviewsMock: FC = () => {
  const tableProps = useRowsTable<MockDueReview>(
    'my-membership-reviews-mock',
    DUE_REVIEWS,
    DUE_REVIEWS,
  );
  return (
    <>
      <Badge variant="warning" shape="pill" className="mb-5">
        {translate('Sample data')}
      </Badge>
      <Table<MockDueReview>
        {...tableProps}
        title={translate('Membership reviews')}
        verboseName={translate('reviews')}
        hideRefresh
        minHeight="auto"
        placeholderHasRetry={false}
        tableActions={
          <BaseButton variant="primary" label={translate('Review next')} />
        }
        columns={[
          {
            title: translate('Project'),
            render: ({ row }) => (
              <span className="text-primary">{row.project}</span>
            ),
          },
          {
            title: translate('Organization'),
            render: ({ row }) => <>{row.organization}</>,
          },
          {
            title: translate('Members'),
            render: ({ row }) => <>{row.members}</>,
          },
          {
            title: translate('Due'),
            render: ({ row }) => (
              <span className="flex items-center gap-2">
                {formatDate(row.due)}
                <Badge
                  variant={row.overdue ? 'danger' : 'warning'}
                  shape="pill"
                >
                  {row.overdue ? translate('Overdue') : translate('Due')}
                </Badge>
              </span>
            ),
          },
        ]}
      />
    </>
  );
};
