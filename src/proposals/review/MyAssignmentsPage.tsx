import { useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo } from 'react';
import {
  myAssignmentBatchesRetrieve,
  MyAssignmentBatch,
  MyAssignmentItem,
} from 'waldur-js-client';

import { Badge, EmptyState, HelpIcon } from 'waldur-ui';

import { FAST_STALE_TIME } from '@/core/constants';
import { formatDateTime } from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { AssignmentBatchStatusBadge } from '@/proposals/assignments/AssignmentBatchStatusBadge';
import { AssignmentStatusBadge } from '@/proposals/assignments/AssignmentStatusBadge';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { useTable } from '@/table/useTable';

import { ArchivedCallContext, isRowOfArchivedCall } from '../archivedCall';

import { AcceptAssignmentAction } from './AcceptAssignmentAction';
import { DeclineAssignmentAction } from './DeclineAssignmentAction';
import { fetchMyAssignmentBatches } from './fetchMyAssignmentBatches';
import { MyReviewsLayout } from './MyReviewsLayout';
import { useMyWorkTitle } from './myWorkTitle';
import { ExpiredResponseNotice, ResponseTimeLeft } from './ResponseDeadline';
import { useMyReviewsTabs } from './tabs';

interface AssignmentItemActionsProps {
  item: MyAssignmentItem;
  callUuid: string;
}

// The API reports an item past its deadline as expired even before the
// periodic expiry task has stored that, so Accept and Decline are offered only
// while the response can still be given.
export const AssignmentItemActions: FC<AssignmentItemActionsProps> = ({
  item,
  callUuid,
}) => {
  if (item.is_expired || item.status === 'expired') {
    return <ExpiredResponseNotice expiresAt={item.expires_at} />;
  }
  if (item.status !== 'pending') {
    return null;
  }

  return (
    <div className="flex flex-col gap-1 items-start">
      <div className="flex gap-1.5">
        <AcceptAssignmentAction item={item} callUuid={callUuid} />
        <DeclineAssignmentAction item={item} />
      </div>
      <ResponseTimeLeft expiresAt={item.expires_at} />
    </div>
  );
};

export const AssignmentItemsTable: FC<{
  items: MyAssignmentItem[];
  batchUuid: string;
  callUuid: string;
}> = ({ items, batchUuid, callUuid }) => {
  const tableProps = useTable<MyAssignmentItem>({
    table: `MyAssignmentItems-${batchUuid}`,
    fetchData: () =>
      Promise.resolve({ rows: items, resultCount: items.length }),
  });
  // The fetcher closes over the items: without fetching again, an answered
  // one would keep its Accept and Decline.
  const { fetch } = tableProps;
  useEffect(() => {
    fetch();
  }, [items, fetch]);

  return (
    <Table<MyAssignmentItem>
      {...tableProps}
      columns={[
        {
          title: translate('Proposal'),
          render: ({ row: item }) => (
            <>
              <div className="text-primary">{item.proposal_name}</div>
              <span className="text-quaternary">{item.proposal_slug}</span>
              {item.proposal_summary && (
                <p className="text-quaternary mt-1 mb-0">
                  {item.proposal_summary}
                </p>
              )}
            </>
          ),
        },
        {
          title: translate('Status'),
          render: ({ row: item }) => (
            <AssignmentStatusBadge
              status={item.status}
              statusDisplay={item.status_display}
              size="sm"
            />
          ),
        },
        {
          title: translate('Affinity'),
          render: ({ row: item }) =>
            item.affinity_score !== null
              ? `${Math.round(item.affinity_score * 100)}%`
              : '-',
        },
        {
          title: translate('COI'),
          render: ({ row: item }) =>
            item.has_coi ? (
              <span className="inline-flex items-center gap-1">
                <Badge variant="danger" size="sm" tone="outline">
                  {translate('COI detected')}
                </Badge>
                <HelpIcon
                  label={translate(
                    'A potential conflict of interest was detected for this proposal. It may be blocked from assignment.',
                  )}
                  size={14}
                />
              </span>
            ) : (
              <span className="text-quaternary">-</span>
            ),
        },
        {
          title: translate('Actions'),
          render: ({ row: item }) => (
            <AssignmentItemActions item={item} callUuid={callUuid} />
          ),
        },
      ]}
      verboseName={translate('proposals')}
      hideTitle
      hasActionBar={false}
      hasPagination={false}
      hoverShadow={false}
      placeholderHasRetry={false}
      minHeight="auto"
    />
  );
};

interface BatchExpandableRowProps {
  row: MyAssignmentBatch;
}

const BatchExpandableRow: FC<BatchExpandableRowProps> = ({ row }) => {
  const { data: batch, isLoading } = useQuery({
    queryKey: ['myAssignmentBatchDetail', row.uuid],
    queryFn: () =>
      myAssignmentBatchesRetrieve({ path: { uuid: row.uuid } }).then(
        (r) => r.data,
      ),
    staleTime: FAST_STALE_TIME,
  });

  if (isLoading) {
    return (
      <ExpandableContainer>
        <LoadingSpinner />
      </ExpandableContainer>
    );
  }

  if (!batch) {
    return (
      <ExpandableContainer>
        <EmptyState size="sm" message={translate('No data available.')} />
      </ExpandableContainer>
    );
  }

  return (
    <ExpandableContainer>
      {batch.manager_notes && (
        <div className="mb-2.5 p-2.5 bg-tertiary dark:bg-quaternary rounded-lg">
          <strong>{translate('Notes from manager')}:</strong>
          <p className="mb-0 mt-1">{batch.manager_notes}</p>
        </div>
      )}

      {/* An archived call takes no answer: Accept and Decline say why. */}
      <ArchivedCallContext.Provider value={isRowOfArchivedCall(row)}>
        <AssignmentItemsTable
          items={batch.items}
          batchUuid={row.uuid}
          callUuid={batch.call_uuid}
        />
      </ArchivedCallContext.Provider>
    </ExpandableContainer>
  );
};

export const MyAssignmentsPage: FC = () => {
  const myWorkTitle = useMyWorkTitle();
  const tabs = useMyReviewsTabs();

  // Expired batches stay listed so the reviewer sees why they can no longer
  // respond; the tab count asks for sent batches only.
  const filter = useMemo(
    () => ({
      status: ['sent', 'expired'],
    }),
    [],
  );

  const tableProps = useTable({
    table: 'MyAssignmentBatchesTable',
    fetchData: fetchMyAssignmentBatches,
    filter,
    queryField: 'call_name',
  });

  return (
    <MyReviewsLayout>
      <Table<MyAssignmentBatch>
        {...tableProps}
        title={myWorkTitle}
        tabs={tabs}
        columns={[
          {
            id: 'call',
            title: translate('Call'),
            render: ({ row }) => (
              <span className="text-primary">{row.call_name}</span>
            ),
            keys: ['call_name'],
          },
          {
            id: 'status',
            title: translate('Status'),
            render: ({ row }) => (
              <AssignmentBatchStatusBadge
                status={row.status}
                statusDisplay={row.status_display}
                size="sm"
              />
            ),
            keys: ['status', 'status_display'],
          },
          {
            id: 'items',
            title: translate('Proposals'),
            render: ({ row }) => (
              <div>
                <span className="text-warning">{row.items_pending_count}</span>
                <span className="text-quaternary"> / {row.items_count}</span>
                <span className="text-quaternary ms-1">
                  {translate('pending')}
                </span>
              </div>
            ),
            keys: ['items_count', 'items_pending_count'],
          },
          {
            id: 'sent_at',
            title: translate('Sent'),
            render: ({ row }) => <>{formatDateTime(row.sent_at)}</>,
            keys: ['sent_at'],
          },
          {
            id: 'expires_at',
            title: translate('Expires'),
            render: ({ row }) =>
              row.status === 'expired' ? (
                <ExpiredResponseNotice expiresAt={row.expires_at} />
              ) : (
                <div className="flex flex-col gap-1 items-start">
                  <span>
                    {row.expires_at ? formatDateTime(row.expires_at) : '-'}
                  </span>
                  {row.status === 'sent' && (
                    <ResponseTimeLeft expiresAt={row.expires_at} />
                  )}
                </div>
              ),
            keys: ['expires_at', 'is_expired', 'status'],
          },
        ]}
        verboseName={translate('assignment batches')}
        expandableRow={BatchExpandableRow}
        hasQuery
      />
    </MyReviewsLayout>
  );
};
