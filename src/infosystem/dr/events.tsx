import { useQuery } from '@tanstack/react-query';
import { FC, useEffect, useMemo, useRef } from 'react';
import {
  DrEvent,
  DrOperation,
  infosystemDrOperationsTimelineList,
} from 'waldur-js-client';

import { Badge, BadgeVariant, CopyButton } from 'waldur-ui';

import { formatDateTimeWithSeconds } from '@/core/dateUtils';
import { formatLocalePercent } from '@/core/formatNumber';
import { formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { DR_QUERY_KEY, getOperationLabel, getStageLabel } from './labels';
import { isActive, POLL_INTERVAL } from './progress';

type Detail = Record<string, unknown>;

/**
 * Why an operation failed or was aborted, as the API says it on the
 * operation; null otherwise. Not in the SDK yet.
 */
interface Failure {
  reason_code: string;
  cause: string | null;
  detail: {
    component?: string;
    artifact?: string;
    gate?: string;
    profile?: string;
    resource?: string;
    limit?: string;
    incident?: string;
  } | null;
}

/** Who wrote an event: the DR service, or the portal for a user. Not in the SDK yet. */
type SourcedEvent = DrEvent & {
  source?: 'service' | 'waldur';
  user_uuid?: string | null;
  user_name?: string | null;
};

/** What the executor reports of progress, shown on its own. */
const PROGRESS_KEYS = [
  'component',
  'artifact',
  'step',
  'bytesDone',
  'bytesTotal',
  'itemsDone',
  'itemsTotal',
];

/** Where a failure happened, in the order they are said. */
const SUBJECT_KEYS = [
  'profile',
  'component',
  'artifact',
  'gate',
  'resource',
  'limit',
];

/** Said elsewhere in a failure line, or not about the failure at all. */
const FAILURE_OWN_KEYS = ['cause', 'incident', 'message', ...PROGRESS_KEYS];

/** `precondition-failed` as `precondition failed`. */
const humanize = (code: string) => code.replace(/[-_]+/g, ' ').trim();

const scalar = (value: unknown) =>
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean';

/**
 * Why an operation failed or was aborted, in one line: `precondition
 * failed: target not configured (profile lab-dr-tenant) · incident
 * a12c8152-0007`. The causes are an open vocabulary: an unknown code is
 * shown as it is, and other keys of the detail follow as `key value`.
 */
export const describeFailure = (
  reasonCode: string | null | undefined,
  detail: Detail | null | undefined,
  { withIncident = true }: { withIncident?: boolean } = {},
) => {
  const data = detail || {};
  const cause = scalar(data.cause) ? humanize(String(data.cause)) : null;
  const head = [reasonCode && humanize(reasonCode), cause]
    .filter(Boolean)
    .join(': ');
  const subjects = [
    ...SUBJECT_KEYS.filter((key) => scalar(data[key])).map(
      (key) => `${key} ${data[key]}`,
    ),
    ...Object.keys(data)
      .filter(
        (key) =>
          !SUBJECT_KEYS.includes(key) &&
          !FAILURE_OWN_KEYS.includes(key) &&
          scalar(data[key]),
      )
      .map((key) => `${humanize(key)} ${data[key]}`),
  ];
  const parts = [
    [head, subjects.length ? `(${subjects.join(', ')})` : '']
      .filter(Boolean)
      .join(' '),
    scalar(data.message) ? String(data.message) : null,
    withIncident && scalar(data.incident)
      ? translate('incident {incident}', { incident: String(data.incident) })
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

/** What a progress event says: `is-web-1 · disk-0 · reading · 3 GB of 10 GB · 2 of 7`. */
const describeProgressDetail = (detail: Detail | null | undefined) => {
  if (!detail) return null;
  const parts = [
    scalar(detail.component) && String(detail.component),
    scalar(detail.artifact) && String(detail.artifact),
    scalar(detail.step) && String(detail.step),
    typeof detail.bytesTotal === 'number'
      ? translate('{done} of {total}', {
          done: formatFilesize(Number(detail.bytesDone ?? 0), 'B'),
          total: formatFilesize(detail.bytesTotal, 'B'),
        })
      : typeof detail.bytesDone === 'number'
        ? formatFilesize(detail.bytesDone, 'B')
        : null,
    typeof detail.itemsTotal === 'number'
      ? translate('item {done} of {total}', {
          done: Number(detail.itemsDone ?? 0),
          total: detail.itemsTotal,
        })
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

const isFailure = (event: string) => event === 'failed' || event === 'aborted';

/** An event's details: the failure line, or the progress it reports. */
const describeEvent = (event: DrEvent) =>
  isFailure(event.event)
    ? describeFailure(event.reason_code, event.detail as Detail)
    : describeProgressDetail(event.detail as Detail) ||
      (event.reason_code ? humanize(event.reason_code) : null);

const EVENT_VARIANTS: Record<string, BadgeVariant> = {
  completed: 'success',
  failed: 'danger',
  aborted: 'warning',
  started: 'info',
  progress: 'info',
};

const getEventLabel = (event: string) =>
  ({
    accepted: translate('Accepted'),
    started: translate('Started'),
    progress: translate('Progress'),
    'state-changed': translate('State changed'),
    completed: translate('Completed'),
    failed: translate('Failed'),
    aborted: translate('Aborted'),
  })[event] ?? humanize(event);

/** The events of an operation, asked again while it is still going. */
const useTimeline = (operation: DrOperation, enabled = true) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, 'timeline', operation.uuid],
    queryFn: () =>
      infosystemDrOperationsTimelineList({
        path: { uuid: operation.uuid },
      }).then((response) => response.data),
    enabled,
    refetchInterval: isActive(operation) ? POLL_INTERVAL : false,
  });

/** One row of the events table, with a text to search. */
/** Who wrote an event: `by Jane Doe` or `portal` for one the portal wrote, `DR service` for the agent's. */
const getSourceText = (event: SourcedEvent) =>
  event.source === 'waldur'
    ? event.user_name
      ? translate('by {user}', { user: event.user_name })
      : translate('portal')
    : event.source === 'service'
      ? translate('DR service')
      : '';

const EventSource: FC<{ event: SourcedEvent }> = ({ event }) =>
  event.source === 'waldur' ? (
    <Badge variant="info" data-testid="dr-event-source" data-source="waldur">
      {getSourceText(event)}
    </Badge>
  ) : event.source === 'service' ? (
    <span
      className="text-tertiary"
      data-testid="dr-event-source"
      data-source="service"
    >
      {getSourceText(event)}
    </span>
  ) : (
    <>{renderFieldOrDash(null)}</>
  );

interface EventRow extends SourcedEvent {
  time: string;
  text: string;
}

const getColumns = (): Column<EventRow>[] => [
  {
    title: translate('Time'),
    orderField: 'time',
    render: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatDateTimeWithSeconds(row.time)}
      </span>
    ),
    export: (row) => row.time,
  },
  {
    title: translate('Event'),
    render: ({ row }) => (
      <Badge variant={EVENT_VARIANTS[row.event] || 'neutral'}>
        {getEventLabel(row.event)}
      </Badge>
    ),
    export: (row) => row.event,
  },
  {
    title: translate('Stage'),
    render: ({ row }) =>
      renderFieldOrDash(row.stage && getStageLabel(row.stage)),
    export: (row) => row.stage || '',
  },
  {
    title: translate('Progress'),
    render: ({ row }) =>
      row.progress_percent === null ? (
        renderFieldOrDash(null)
      ) : (
        <span className="tabular-nums">
          {formatLocalePercent(row.progress_percent / 100)}
        </span>
      ),
    export: (row) =>
      row.progress_percent === null ? '' : String(row.progress_percent),
  },
  {
    title: translate('By'),
    render: ({ row }) => <EventSource event={row} />,
    export: (row) => getSourceText(row),
  },
  {
    title: translate('Details'),
    render: ({ row }) => {
      const text = describeEvent(row);
      return text ? (
        <span
          className={
            isFailure(row.event)
              ? 'whitespace-normal text-danger'
              : 'whitespace-normal'
          }
          data-testid="dr-event-details"
        >
          {text}
        </span>
      ) : (
        renderFieldOrDash(null)
      );
    },
    export: (row) => describeEvent(row) || '',
  },
];

/** The raw detail of an event, for what the columns leave out. */
const EventDetail: FC<{ row: EventRow }> = ({ row }) => (
  <pre className="mb-0 max-h-64 overflow-auto bg-tertiary p-3 text-xs">
    {JSON.stringify(
      {
        seq: row.seq,
        event: row.event,
        reason_code: row.reason_code,
        detail: row.detail,
        revision: row.revision,
        emitted_at: row.emitted_at,
        received_at: row.received_at,
      },
      null,
      2,
    )}
  </pre>
);

/** Every event the executor reported for an operation, as the audit logs list them. */
export const DrEventsDialog: FC<{ resolve: { operation: DrOperation } }> = ({
  resolve: { operation },
}) => {
  const timeline = useTimeline(operation);
  const rows = useMemo<EventRow[]>(
    () =>
      (timeline.data || []).map((event) => {
        const time = event.emitted_at || event.received_at || '';
        return {
          ...event,
          time,
          text: [
            event.event,
            event.stage && getStageLabel(event.stage),
            describeEvent(event),
            getSourceText(event as SourcedEvent),
          ]
            .filter(Boolean)
            .join(' '),
        };
      }),
    [timeline.data],
  );
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const tableProps = useTable<EventRow>({
    table: `InfosystemDrOperationEvents-${operation.uuid}`,
    fetchData: (request) =>
      createClientPaginatedFetcher(rowsRef.current, { queryField: 'text' })(
        request,
      ),
    queryField: 'text',
  });
  // The fetcher reads the rows: fetch again, quietly, when they change.
  useEffect(() => {
    tableProps.fetch(true);
  }, [rows]);
  const columns = useMemo(getColumns, []);
  return (
    <ModalDialog
      headerLess
      bodyClassName="p-0"
      footer={<CloseDialogButton label={translate('Close')} />}
    >
      <Table<EventRow>
        {...tableProps}
        loading={tableProps.loading || timeline.isLoading}
        error={tableProps.error || timeline.error}
        columns={columns}
        title={translate('Events of the {operation} of {created}', {
          operation: getOperationLabel(operation.operation).toLowerCase(),
          created: formatDateTimeWithSeconds(operation.created),
        })}
        verboseName={translate('events')}
        hasQuery
        enableExport
        placeholderHasRetry={false}
        expandableRow={EventDetail}
        emptyMessage={translate('The executor has not reported on it yet.')}
        initialPageSize={10}
      />
    </ModalDialog>
  );
};

/**
 * Why a failed operation failed, under its state: from the progress it last
 * reported, else from its last failed event.
 */
export const FailureLine: FC<{ row: DrOperation }> = ({ row }) => {
  // The operation's own failure, when the API gives it: what failed or
  // stopped it, and nothing the progress said before.
  const failure = (row as DrOperation & { failure?: Failure | null }).failure;
  const failed = row.state === 'FAILED';
  const timeline = useTimeline(row, failed && !failure);
  if (!failure && !failed) return null;
  let reason: string | null;
  let detail: Detail | null;
  if (failure) {
    reason = failure.reason_code || row.reason_code;
    detail = {
      ...(failure.detail || {}),
      ...(failure.cause ? { cause: failure.cause } : {}),
    };
  } else {
    // Only the failed event's own reason and detail: a progress detail is
    // where the work was, not why it failed.
    const event = [...(timeline.data || [])]
      .reverse()
      .find((item) => item.event === 'failed');
    reason = event?.reason_code || row.reason_code;
    detail = (event?.detail as Detail) || null;
  }
  const text = describeFailure(reason, detail, { withIncident: false });
  const incident = scalar(detail?.incident) ? String(detail.incident) : null;
  if (!text && !incident) return null;
  return (
    <span
      className="inline-flex max-w-72 flex-wrap items-center gap-x-1 whitespace-normal text-xs text-danger"
      data-testid="dr-failure-reason"
    >
      {text}
      {incident && (
        <span className="inline-flex items-center gap-1">
          {text && ' · '}
          {translate('incident {incident}', { incident })}
          <CopyButton
            value={incident}
            name={translate('incident')}
            iconOnly
            label={translate('Copy incident {incident}', { incident })}
            copiedLabel={translate('Copied')}
          />
        </span>
      )}
    </span>
  );
};
