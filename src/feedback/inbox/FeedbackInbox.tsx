import { FC, useMemo } from 'react';
import { useSelector } from 'react-redux';
import {
  feedbackReportsFacetsList,
  feedbackReportsList,
} from 'waldur-js-client';

import { useMicroApps } from 'waldur-shell';
import { Code, PropertyItem } from 'waldur-ui';

import { tabTableProps } from '@/administration/tabTableProps';
import { formatDate, formatDateTime } from '@/core/dateUtils';
import { Link } from '@/core/Link';
import { AttachmentItem } from '@/form/upload/AttachmentItem';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { createFetcher } from '@/table/api';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import {
  FeedbackReportsFilter,
  FeedbackReportsFilterFormId,
} from '@/table/generated/FeedbackReportsFilter';
import Table from '@/table/Table';
import { Column, TableWithPortal } from '@/table/types';
import { useFilterValues } from '@/table/useFilterValues';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';
import { isStaff } from '@/workspace/selectors';

import {
  getReportStateLabel,
  getSentimentLabel,
  ReportStateBadge,
  SentimentBadge,
} from '../labels';
import { FeedbackReport } from '../types';

import {
  ExportMatchingButton,
  FeedbackBulkActions,
  FeedbackReportActions,
  LoadedRowsContext,
} from './FeedbackReportActions';
import { getInboxFilter } from './inboxFilter';
import { ShareableToggle } from './ShareableToggle';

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

const FeedbackReportExpandableRow = ({
  row,
  fetch,
}: {
  row: FeedbackReport;
  fetch: () => void;
}) => (
  <ExpandableContainer asTable>
    <PropertyItem
      label={translate('Sent')}
      value={propVal.date(row.created, { precision: 'datetime' })}
    />
    <PropertyItem label={translate('Comment')} value={row.comment} />
    {row.screenshot && (
      <PropertyItem
        label={translate('Screenshot')}
        // The card is taller than a line: the label sits at its top.
        labelClass="self-start"
        valueClass="self-start"
        value={
          <div className="flex flex-col gap-2">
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
            <ShareableToggle row={row} refetch={fetch} />
          </div>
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

// Counts what each filter can still take; see '@/table/facets'.
const reportFacets = { fetch: feedbackReportsFacetsList };

// Filter values are kept per table, so they are read by the table's name.
const TABLE = 'FeedbackInbox';

/** Every report sent through a collector, for staff and support to triage. */
export const FeedbackInbox: FC<Partial<TableWithPortal>> = ({ portal }) => {
  const values = useFilterValues(TABLE);
  const deployedApps = useMicroApps(import.meta.env.BASE_URL);
  const microApps = useMemo(
    () => deployedApps.map((app) => ({ label: app.title, value: app.name })),
    [deployedApps],
  );
  const filter = useMemo(() => getInboxFilter(values), [values]);
  const staff = useSelector(isStaff);
  const tableProps = useTable({
    table: TABLE,
    fetchData: createFetcher(feedbackReportsList),
    queryField: 'query',
    filter,
    facets: reportFacets,
  });
  const columns: Column<FeedbackReport>[] = [
    {
      id: 'user_full_name',
      keys: ['user_full_name', 'organization_names'],
      title: translate('From'),
      render: ({ row }) => (
        <div className="flex flex-col">
          <span>{renderFieldOrDash(row.user_full_name)}</span>
          <span className="text-quaternary">
            {renderFieldOrDash(row.organization_names.join(', '))}
          </span>
        </div>
      ),
      orderField: 'user_full_name',
      export: 'user_full_name',
    },
    {
      id: 'organization_names',
      visible: false,
      title: translate('Organization'),
      render: null,
      export: (row) => row.organization_names.join(', '),
    },
    // Widths keep every column in view; the time sent is in the details.
    {
      id: 'created',
      keys: ['created'],
      title: translate('Sent'),
      width: '110px',
      render: ({ row }) => formatDate(row.created),
      orderField: 'created',
      export: (row) => formatDateTime(row.created),
    },
    {
      id: 'sentiment',
      keys: ['sentiment'],
      title: translate('Sentiment'),
      render: ({ row }) => <SentimentBadge sentiment={row.sentiment} />,
      orderField: 'sentiment',
      export: (row) => getSentimentLabel(row.sentiment),
    },
    {
      id: 'comment',
      visible: false,
      title: translate('Comment'),
      render: null,
      export: 'comment',
    },
    {
      id: 'route_name',
      keys: ['context'],
      title: translate('Page'),
      width: '150px',
      render: ({ row }) =>
        renderFieldOrDash(row.context.element?.page ?? row.context.path),
      // Paths carry UUIDs, so the column sorts by the route they open.
      orderField: 'route_name',
      export: (row) => row.context.element?.page ?? row.context.path,
    },
    {
      id: 'state',
      keys: ['state'],
      title: translate('State'),
      width: '110px',
      render: ({ row }) => <ReportStateBadge state={row.state} />,
      orderField: 'state',
      export: (row) => getReportStateLabel(row.state),
    },
    {
      id: 'backend_version',
      keys: ['backend_version'],
      title: translate('Version'),
      width: '110px',
      render: ({ row }) => renderFieldOrDash(row.backend_version),
      orderField: 'backend_version',
      export: 'backend_version',
    },
    {
      id: 'collector_name',
      optional: true,
      keys: ['collector_name'],
      title: translate('Collector'),
      render: ({ row }) => renderFieldOrDash(row.collector_name),
      orderField: 'collector_name',
      export: 'collector_name',
    },
  ];

  return (
    <LoadedRowsContext.Provider value={tableProps.rows as FeedbackReport[]}>
      <Table<FeedbackReport>
        {...tableProps}
        {...tabTableProps(portal)}
        columns={columns}
        verboseName={translate('feedback')}
        hasQuery
        enableExport
        tableActions={
          staff && (
            <ExportMatchingButton filter={filter} query={tableProps.query} />
          )
        }
        enableMultiSelect
        hasOptionalColumns
        multiSelectActions={FeedbackBulkActions}
        filters={<FeedbackReportsFilter microApps={microApps} />}
        formId={FeedbackReportsFilterFormId}
        expandableRow={FeedbackReportExpandableRow}
        rowActions={({ row }) => (
          <FeedbackReportActions
            row={row}
            refetch={tableProps.fetch}
            resetSelection={tableProps.resetSelection}
          />
        )}
        emptyMessage={translate(
          'Feedback users send from any page shows up here.',
        )}
      />
    </LoadedRowsContext.Provider>
  );
};
