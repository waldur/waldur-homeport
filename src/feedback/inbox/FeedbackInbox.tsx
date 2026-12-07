import { useMemo } from 'react';
import { feedbackReportsList } from 'waldur-js-client';

import { useMicroApps } from 'waldur-shell';
import { Code, PropertyItem } from 'waldur-ui';

import { formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { AttachmentItem } from '@/form/upload/AttachmentItem';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { createFetcher } from '@/table/api';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import {
  FeedbackReportsFilter,
  FeedbackReportsFilterFormId,
  selectFeedbackReportsFilter,
} from '@/table/generated/FeedbackReportsFilter';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { ReportStateBadge, SentimentBadge } from '../labels';
import { FeedbackReport } from '../types';

import { FeedbackReportActions } from './FeedbackReportActions';

const contextRows = (row: FeedbackReport) =>
  [
    [translate('Route'), row.context.route_name],
    [translate('Path'), row.context.path],
    [translate('Browser'), row.context.browser],
    [translate('Window size'), row.context.viewport],
    [translate('Language'), row.context.locale],
    [translate('Theme'), row.context.theme],
    [translate('Frontend version'), row.context.frontend_version],
  ] as const;

const FeedbackReportExpandableRow = ({ row }: { row: FeedbackReport }) => (
  <ExpandableContainer asTable>
    <PropertyItem label={translate('Comment')} value={row.comment} />
    {row.screenshot && (
      <PropertyItem
        label={translate('Screenshot')}
        // The card is taller than a line: the label sits at its top.
        labelClass="self-start"
        valueClass="self-start"
        value={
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
    {row.context.element && (
      <PropertyItem
        label={translate('Element')}
        value={
          <div className="flex flex-col gap-1">
            <span className="text-primary">
              {row.context.element.label ?? row.context.element.selector}
            </span>
            <Code>{row.context.element.selector}</Code>
          </div>
        }
      />
    )}
    <PropertyItem
      label={translate('Page')}
      value={
        row.context.route_name
          ? propVal.link(translate('Open page'), {
              state: row.context.route_name,
              params: row.context.route_params,
            })
          : null
      }
    />
    {contextRows(row).map(([label, value]) => (
      <PropertyItem key={label} label={label} value={value} />
    ))}
    <PropertyItem
      label={translate('Support request')}
      value={
        row.issue_uuid ? (
          <Link
            state="support.detail"
            params={{ issue_uuid: row.issue_uuid }}
            label={row.issue_key}
          />
        ) : null
      }
    />
    <PropertyItem label={translate('Tags')} value={propVal.list(row.tags)} />
    <PropertyItem
      label={translate('Internal note')}
      value={row.internal_note || null}
    />
    <PropertyItem
      label={translate('Reply to the author')}
      value={row.resolution_message || null}
    />
  </ExpandableContainer>
);

/** Every report sent through a collector, for staff and support to triage. */
export const FeedbackInbox = () => {
  const values = useFilterValues(FeedbackReportsFilterFormId);
  const deployedApps = useMicroApps(import.meta.env.BASE_URL);
  const microApps = useMemo(
    () => deployedApps.map((app) => ({ label: app.title, value: app.name })),
    [deployedApps],
  );
  const filter = useMemo(() => selectFeedbackReportsFilter(values), [values]);
  const tableProps = useTable({
    table: 'FeedbackInbox',
    fetchData: createFetcher(feedbackReportsList),
    queryField: 'query',
    filter,
  });
  const columns: Column<FeedbackReport>[] = [
    {
      title: translate('From'),
      render: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-primary">
            {renderFieldOrDash(row.user_full_name)}
          </span>
          <span>{renderFieldOrDash(row.organization_names.join(', '))}</span>
        </div>
      ),
    },
    {
      title: translate('Sentiment'),
      render: ({ row }) => <SentimentBadge sentiment={row.sentiment} />,
    },
    {
      title: translate('Page'),
      render: ({ row }) =>
        renderFieldOrDash(row.context.element?.page ?? row.context.path),
    },
    {
      title: translate('State'),
      render: ({ row }) => <ReportStateBadge state={row.state} />,
    },
    {
      title: translate('Assignee'),
      render: ({ row }) => renderFieldOrDash(row.assignee_full_name),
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
      hasQuery
      filters={<FeedbackReportsFilter microApps={microApps} />}
      formId={FeedbackReportsFilterFormId}
      expandableRow={FeedbackReportExpandableRow}
      rowActions={({ row }) => (
        <FeedbackReportActions row={row} refetch={tableProps.fetch} />
      )}
      emptyMessage={translate(
        'Feedback users send from any page shows up here.',
      )}
    />
  );
};
