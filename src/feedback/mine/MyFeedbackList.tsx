import { ChatCircleDotsIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { feedbackReportsList } from 'waldur-js-client';

import { BaseButton, PropertyItem } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { AttachmentItem } from '@/form/upload/AttachmentItem';
import { translate } from '@/i18n';
import { createFetcher } from '@/table/api';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { useUser } from '@/workspace/hooks';

import { ReportStateBadge, SentimentBadge } from '../labels';
import { FeedbackReport } from '../types';
import { openFeedbackWidget } from '../widget/FeedbackWidget';
import { useAvailableCollector } from '../widget/useAvailableCollector';

const MyFeedbackExpandableRow = ({ row }: { row: FeedbackReport }) => (
  <ExpandableContainer asTable>
    <PropertyItem label={translate('Your comment')} value={row.comment} />
    <PropertyItem
      label={translate('Reply')}
      value={row.resolution_message || null}
    />
    {row.screenshot && (
      <PropertyItem
        label={translate('Screenshot')}
        // The card is taller than a line: the label sits at its top.
        labelClass="self-start"
        valueClass="self-start"
        value={
          // Fetched with the session, like the inbox: the file is not public.
          <AttachmentItem
            attachment={{
              uuid: row.uuid,
              file: row.screenshot,
              file_name: 'screenshot.webp',
              mime_type: 'image/webp',
              file_size: undefined,
              created: row.created,
            }}
            downloadable
          />
        }
      />
    )}
  </ExpandableContainer>
);

/** The user's own reports, with their state and our reply. */
export const MyFeedbackList = () => {
  const { collector } = useAvailableCollector();
  const sendButton = collector ? (
    <BaseButton
      variant="tertiary"
      size="lg"
      iconNode={<ChatCircleDotsIcon weight="bold" />}
      label={translate('Send feedback')}
      onClick={openFeedbackWidget}
    />
  ) : null;
  const user = useUser();
  const filter = useMemo(() => ({ user_uuid: user?.uuid }), [user?.uuid]);
  const tableProps = useTable({
    table: 'MyFeedbackReports',
    fetchData: createFetcher(feedbackReportsList),
    // Staff and support would otherwise list everyone's reports here.
    filter,
    queryField: 'query',
  });
  const columns: Column<FeedbackReport>[] = [
    {
      title: translate('Feedback'),
      render: ({ row }) => (
        <div className="line-clamp-2 max-w-[440px] whitespace-normal text-primary">
          {renderFieldOrDash(row.comment)}
        </div>
      ),
    },
    {
      title: translate('Sentiment'),
      render: ({ row }) => <SentimentBadge sentiment={row.sentiment} />,
    },
    {
      title: translate('Page'),
      render: ({ row }) => renderFieldOrDash(row.context.path),
    },
    {
      title: translate('State'),
      render: ({ row }) => <ReportStateBadge state={row.state} />,
    },
    {
      title: translate('Sent'),
      render: ({ row }) => formatDateTime(row.created),
    },
  ];

  return (
    <Table<FeedbackReport>
      {...tableProps}
      columns={columns}
      verboseName={translate('feedback')}
      title={translate('My feedback')}
      hasQuery
      expandableRow={MyFeedbackExpandableRow}
      emptyMessage={translate(
        'Feedback you send from any page shows up here, with our reply.',
      )}
      placeholderActions={sendButton}
      tableActions={sendButton}
    />
  );
};
