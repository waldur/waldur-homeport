import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC, ReactNode, useEffect, useMemo, useState } from 'react';
import {
  DrEvent,
  DrOperation,
  DrProgressDetail,
  DrStageTiming,
  infosystemDrOperationsCommandRetrieve,
  infosystemDrOperationsTimelineList,
} from 'waldur-js-client';

import {
  Badge,
  BaseButton,
  Card,
  cn,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  NoResult,
  Progress,
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineIcon,
  TimelineItem,
  Tooltip,
} from 'waldur-ui';

import {
  formatDateTimeWithSeconds,
  formatDayMonthTime,
  formatTime,
  parseDate,
} from '@/core/dateUtils';
import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';
import { formatDurationText } from '@/property/formats/measure';
import { SimpleTable } from '@/table/SimpleTable';
import { renderFieldOrDash } from '@/table/utils';

import { ACTIVE_STATES, DR_QUERY_KEY } from './labels';

/** How often an operation still going is asked about again. */
export const POLL_INTERVAL = 10000;

export const isActive = (row: DrOperation) => ACTIVE_STATES.includes(row.state);

/** Whole seconds as `3m 20s`, `1h 5m`. */
export const formatSeconds = (seconds: number | null | undefined) =>
  seconds === null || seconds === undefined
    ? null
    : formatDurationText(Math.round(seconds), {});

const formatBytes = (bytes: number) => formatFilesize(bytes, 'B');

const GIB = 1024 ** 3;

const getProvisionedHint = () =>
  translate(
    'Provisioned size. Much less of it crosses the network when only the used blocks are exported, and the stored compressed package is smaller again.',
  );

/** A provisioned size, said to be one in its tooltip. */
const Provisioned: FC<{ bytes: number; testId?: string }> = ({
  bytes,
  testId,
}) => (
  <Tooltip label={getProvisionedHint()}>
    <span className="tabular-nums" data-testid={testId}>
      {formatBytes(bytes)}
    </span>
  </Tooltip>
);

/** The last part of an artifact's path: `disk-0` of `snapshots/vm/x/disk-0`. */
const shortArtifact = (artifact: string) =>
  artifact.split('/').filter(Boolean).pop() || artifact;

/** A disk's step, with how much of it is read while it is being read. */
const describeDiskStep = (
  step: string,
  bytesDone?: number | null,
  bytesTotal?: number | null,
) => {
  if (step === 'reading') {
    return bytesTotal
      ? translate('reading {done} of {total}', {
          done: formatBytes(bytesDone ?? 0),
          total: formatBytes(bytesTotal),
        })
      : translate('reading');
  }
  return (
    {
      preparing: translate('preparing'),
      stored: translate('stored'),
      finalizing: translate('finalizing'),
    }[step] ?? step
  );
};

const describeStep = (detail: DrProgressDetail) =>
  describeDiskStep(detail.step, detail.bytesDone, detail.bytesTotal);

/**
 * What the operation does now, in one line: `is-web-1 · disk-0 · reading
 * 3.2 GB of 10 GB · disk 4 of 7`.
 */
const describeProgress = (detail: DrProgressDetail | null) => {
  if (!detail) return null;
  const parts = [
    detail.component,
    detail.artifact && shortArtifact(detail.artifact),
    detail.step && describeStep(detail),
    detail.itemsTotal
      ? translate('disk {current} of {total}', {
          // itemsDone counts the finished disks; the current one is next.
          current: Math.min((detail.itemsDone ?? 0) + 1, detail.itemsTotal),
          total: detail.itemsTotal,
        })
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

/**
 * What the operation does now, from each disk's own latest step: the one
 * disk in flight as `is-web-1 · disk-0 · reading 3.2 GB of 10 GB · disk 4
 * of 7`, several as `3 disks in progress, 2 of 7 done`. The latest event
 * alone would jump between disks read at once. Before any disk has started
 * (or from an executor that reports no disks), the latest event says it.
 */
const describeCurrent = (operation: DrOperation, total?: number) => {
  const artifacts = operation.timing?.artifacts || [];
  const running = artifacts.filter((artifact) => !artifact.finished_at);
  const done = artifacts.length - running.length;
  if (running.length > 1) {
    return total
      ? translate('{running} disks in progress, {done} of {total} done', {
          running: running.length,
          done,
          total,
        })
      : translate('{running} disks in progress, {done} done', {
          running: running.length,
          done,
        });
  }
  if (running.length === 1) {
    const [disk] = running;
    const parts = [
      disk.component,
      shortArtifact(disk.artifact),
      disk.step &&
        describeDiskStep(disk.step, disk.bytes_done, disk.bytes_total),
      total
        ? translate('disk {current} of {total}', {
            current: Math.min(done + 1, total),
            total,
          })
        : null,
    ].filter(Boolean);
    return parts.join(' · ');
  }
  return describeProgress(operation.progress_detail);
};

/** The time of the estimated end, with its day when it is not today. */
const formatEnd = (end: string) =>
  parseDate(end).hasSame(DateTime.now(), 'day')
    ? formatTime(end)
    : formatDayMonthTime(end);

/** The bar, the percent, and what the operation does now. */
export const ProgressCell: FC<{ row: DrOperation }> = ({ row }) => {
  const active = isActive(row);
  // Only an operation still going is read for its manifest here.
  const manifest = useManifestComponents(row.uuid, active);
  const step = active
    ? describeCurrent(
        row,
        getManifestTotals(manifest.data).disks ||
          row.progress_detail?.itemsTotal,
      )
    : null;
  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-2">
        <Progress
          className="flex-1"
          value={row.progress_percent}
          label={translate('Progress')}
          variant={row.state === 'FAILED' ? 'danger' : 'primary'}
        />
        <span className="text-sm tabular-nums">{row.progress_percent}%</span>
      </span>
      {step && (
        <span
          className="text-xs text-tertiary whitespace-normal"
          data-testid="dr-current-step"
        >
          {step}
        </span>
      )}
      {active && manifest.data && (
        <span className="text-xs text-tertiary whitespace-normal">
          <ManifestTotals manifest={manifest.data} />
        </span>
      )}
    </span>
  );
};

/** How long it is still expected to take, and when it ends: an estimate. */
export const EtaCell: FC<{ row: DrOperation }> = ({ row }) => {
  const { eta_seconds, estimated_end } = row.timing || ({} as never);
  if (!isActive(row) || eta_seconds === null || eta_seconds === undefined) {
    return null;
  }
  const text = estimated_end
    ? translate('about {duration} left, ends at {time}', {
        duration: formatSeconds(eta_seconds),
        time: formatEnd(estimated_end),
      })
    : translate('about {duration} left', {
        duration: formatSeconds(eta_seconds),
      });
  return (
    <Tooltip
      label={translate('An estimate from the pace of the upload so far.')}
    >
      <span className="text-sm" data-testid="dr-eta">
        {text}
      </span>
    </Tooltip>
  );
};

/** Now, ticking every second while `live`: a running stage's runtime grows. */
const useNow = (live: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);
  return now;
};

/** The seconds from `start` to `end`, or to now while it has not ended. */
const runtime = (start: string, end: string | null, now: number) =>
  Math.max(
    0,
    ((end ? parseDate(end).toMillis() : now) - parseDate(start).toMillis()) /
      1000,
  );

const StatusBadge: FC<{ status: 'done' | 'running' | 'waiting' }> = ({
  status,
}) =>
  status === 'done' ? (
    <Badge variant="success">{translate('Done')}</Badge>
  ) : status === 'running' ? (
    <Badge variant="info">{translate('In progress')}</Badge>
  ) : (
    <Badge variant="neutral">{translate('Waiting')}</Badge>
  );

const StagesTable: FC<{ stages: DrStageTiming[]; now: number }> = ({
  stages,
  now,
}) => (
  <SimpleTable<DrStageTiming>
    rows={stages}
    rowKey="stage"
    columns={[
      { title: translate('Stage'), render: ({ row }) => <>{row.stage}</> },
      {
        title: translate('Started'),
        render: ({ row }) => <>{formatDateTimeWithSeconds(row.started_at)}</>,
      },
      {
        title: translate('Runtime'),
        render: ({ row }) => (
          <span className="tabular-nums">
            {formatSeconds(runtime(row.started_at, row.finished_at, now))}
          </span>
        ),
      },
      {
        title: translate('Status'),
        render: ({ row }) => (
          <StatusBadge status={row.finished_at ? 'done' : 'running'} />
        ),
      },
    ]}
  />
);

interface ManifestDisk {
  name?: string;
  sizeGiB?: number;
}

interface ManifestComponent {
  name: string;
  type?: string;
  disks?: ManifestDisk[];
}

type DiskStatus = 'done' | 'running' | 'waiting';

interface DiskRow {
  artifact: string;
  name: string;
  status: DiskStatus;
  step: string | null;
  seconds: number | null;
  bytes: number | null;
  /** Provisioned, from the frozen manifest. */
  expectedBytes: number | null;
  bytesDone?: number;
  bytesTotal?: number;
}

interface VmRow {
  name: string;
  status: DiskStatus;
  disksDone: number;
  disksTotal: number;
  seconds: number | null;
  bytes: number;
  expectedBytes: number | null;
  disks: DiskRow[];
}

const expectedOf = (disk: ManifestDisk | undefined) =>
  disk?.sizeGiB !== undefined ? disk.sizeGiB * GIB : null;

const sumExpected = (disks: { expectedBytes: number | null }[]) =>
  disks.some((disk) => disk.expectedBytes !== null)
    ? disks.reduce((sum, disk) => sum + (disk.expectedBytes || 0), 0)
    : null;

/** The disk index in an artifact path: 2 of `snapshots/vm/x/disk-2`. */
const diskIndex = (artifact: string) => {
  const match = /disk-(\d+)$/.exec(artifact);
  return match ? Number(match[1]) : -1;
};

/**
 * One row per VM of the operation: those of the frozen manifest, waiting
 * until their first disk starts, and their disks from the artifacts'
 * timing, with the read progress of the current one.
 */
const buildVmRows = (
  operation: DrOperation,
  manifest: ManifestComponent[],
  now: number,
): VmRow[] => {
  const artifacts = operation.timing?.artifacts || [];
  const names = [
    ...manifest
      .filter((component) => !component.type || component.type === 'vm')
      .map((component) => component.name),
    ...artifacts.map((artifact) => artifact.component).filter(Boolean),
  ].filter((name, index, all) => all.indexOf(name) === index);

  return names.map((name) => {
    const own = artifacts.filter((artifact) => artifact.component === name);
    const declared =
      manifest.find((component) => component.name === name)?.disks || [];
    const count = Math.max(
      declared.length,
      ...own.map((artifact) => diskIndex(artifact.artifact) + 1),
      own.length,
    );
    const disks: DiskRow[] = Array.from({ length: count }, (_, index) => {
      const timing = own.find(
        (artifact) => diskIndex(artifact.artifact) === index,
      );
      const status: DiskStatus = timing?.finished_at
        ? 'done'
        : timing
          ? 'running'
          : 'waiting';
      return {
        artifact: timing?.artifact || `snapshots/vm/${name}/disk-${index}`,
        name: declared[index]?.name || `disk-${index}`,
        status,
        // Each disk's own latest step: several may be read at once.
        step:
          status === 'done'
            ? translate('stored')
            : timing?.step
              ? describeDiskStep(
                  timing.step,
                  timing.bytes_done,
                  timing.bytes_total ?? expectedOf(declared[index]),
                )
              : null,
        seconds: timing
          ? runtime(timing.started_at, timing.finished_at, now)
          : null,
        bytes: timing?.bytes ?? null,
        expectedBytes: expectedOf(declared[index]),
        bytesDone: timing?.bytes_done ?? undefined,
        bytesTotal: timing?.bytes_total ?? undefined,
      };
    });
    const disksDone = disks.filter((disk) => disk.status === 'done').length;
    const starts = own.map((artifact) => artifact.started_at).sort();
    const ends = own
      .map((artifact) => artifact.finished_at)
      .filter(Boolean)
      .sort();
    const finished = count > 0 && disksDone === count;
    return {
      name,
      status: finished ? 'done' : own.length ? 'running' : 'waiting',
      disksDone,
      disksTotal: count,
      seconds: starts.length
        ? runtime(starts[0], finished ? ends[ends.length - 1] : null, now)
        : null,
      bytes: own.reduce((sum, artifact) => sum + (artifact.bytes || 0), 0),
      expectedBytes: sumExpected(disks),
      disks,
    };
  });
};

const DiskLine: FC<{ disk: DiskRow }> = ({ disk }) => (
  <li className="flex flex-col gap-1" data-testid="dr-disk">
    <span className="flex flex-wrap items-center gap-x-2 text-sm">
      <span className="font-medium">{disk.name}</span>
      <StatusBadge status={disk.status} />
      {disk.status === 'done' && disk.bytes !== null ? (
        <span className="text-tertiary">
          {translate('{size} stored', { size: formatBytes(disk.bytes) })}
        </span>
      ) : (
        disk.step && <span className="text-tertiary">{disk.step}</span>
      )}
      {disk.seconds !== null && (
        <span className="tabular-nums text-tertiary">
          {formatSeconds(disk.seconds)}
        </span>
      )}
      {disk.expectedBytes !== null && (
        <span className="text-tertiary">
          {translate('Size:')} <Provisioned bytes={disk.expectedBytes} />
        </span>
      )}
    </span>
    {disk.status === 'running' && (disk.bytesTotal || disk.expectedBytes) ? (
      <Progress
        className="max-w-80"
        size="sm"
        value={Math.min(
          100,
          Math.round(
            ((disk.bytesDone ?? 0) * 100) /
              (disk.bytesTotal || disk.expectedBytes),
          ),
        )}
        label={translate('Read of {name}', { name: disk.name })}
      />
    ) : null}
  </li>
);

const VmTable: FC<{ rows: VmRow[] }> = ({ rows }) => (
  <SimpleTable<VmRow>
    rows={rows}
    rowKey="name"
    columns={[
      { title: translate('VM'), render: ({ row }) => <>{row.name}</> },
      {
        title: translate('Status'),
        render: ({ row }) => <StatusBadge status={row.status} />,
      },
      {
        title: translate('Disks'),
        render: ({ row }) => (
          <>
            {translate('{done} of {total}', {
              done: row.disksDone,
              total: row.disksTotal,
            })}
          </>
        ),
      },
      {
        title: translate('Runtime'),
        render: ({ row }) => renderFieldOrDash(formatSeconds(row.seconds)),
      },
      {
        title: translate('Stored'),
        render: ({ row }) =>
          row.bytes ? formatBytes(row.bytes) : renderFieldOrDash(null),
      },
      {
        title: translate('Expected size'),
        render: ({ row }) =>
          row.expectedBytes === null ? (
            renderFieldOrDash(null)
          ) : (
            <Provisioned bytes={row.expectedBytes} />
          ),
      },
      {
        title: translate('Disk details'),
        className: 'min-w-72',
        render: ({ row }) =>
          row.disks.length ? (
            <ul className="mb-0 flex list-none flex-col gap-2 p-0">
              {row.disks.map((disk) => (
                <DiskLine key={disk.artifact} disk={disk} />
              ))}
            </ul>
          ) : (
            renderFieldOrDash(null)
          ),
      },
    ]}
  />
);

const describeEventDetail = (event: DrEvent) =>
  describeProgress(event.detail) || renderFieldOrDash(event.reason_code);

/** The dot of an event, by what it says happened. */
const EVENT_DOT: Record<string, string> = {
  completed: 'bg-success',
  failed: 'bg-danger',
  aborted: 'bg-neutral-subtle',
  progress: 'bg-brand-solid',
  started: 'bg-brand-solid',
  accepted: 'bg-brand-subtle',
};

const TimelineTable: FC<{ operation: DrOperation }> = ({ operation }) => {
  const timeline = useQuery({
    queryKey: [DR_QUERY_KEY, 'timeline', operation.uuid],
    queryFn: () =>
      infosystemDrOperationsTimelineList({
        path: { uuid: operation.uuid },
      }).then((response) => response.data),
    // Asked again with the table while the operation is still going.
    refetchInterval: isActive(operation) ? POLL_INTERVAL : false,
  });
  if (timeline.isLoading) return <LoadingSpinner />;
  if (timeline.error) {
    return <LoadingErred loadData={() => timeline.refetch()} />;
  }
  if (!timeline.data?.length) {
    return (
      <NoResult
        title={translate('No events yet')}
        message={translate('The executor has not reported on it yet.')}
        noAction
      />
    );
  }
  return (
    <Card bordered className="max-h-96 overflow-auto p-4">
      <Timeline aria-label={translate('Event timeline')}>
        {timeline.data.map((event) => (
          <TimelineItem key={event.seq} data-testid="dr-event">
            <TimelineConnector />
            <TimelineIcon className="size-8">
              <span
                className={cn(
                  'size-3 rounded-full',
                  EVENT_DOT[event.event] || 'bg-neutral-subtle',
                )}
              />
            </TimelineIcon>
            <TimelineContent className="flex flex-col gap-0.5 pb-3 pt-1.5">
              <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-medium text-primary">{event.event}</span>
                {event.stage && (
                  <span className="text-tertiary">{event.stage}</span>
                )}
                {event.progress_percent !== null && (
                  <span className="tabular-nums text-tertiary">
                    {event.progress_percent}%
                  </span>
                )}
                <span className="ms-auto text-xs text-quaternary">
                  {`#${event.seq} · `}
                  {formatDateTimeWithSeconds(
                    event.emitted_at || event.received_at,
                  )}
                </span>
              </span>
              {(event.detail || event.reason_code) && (
                <span className="text-xs text-tertiary">
                  {describeEventDetail(event)}
                </span>
              )}
            </TimelineContent>
          </TimelineItem>
        ))}
      </Timeline>
    </Card>
  );
};

const Section: FC<{ title: string; children: ReactNode }> = ({
  title,
  children,
}) => (
  <section className="flex flex-col gap-2" aria-label={title}>
    <h5 className="mb-0 text-sm font-semibold">{title}</h5>
    {children}
  </section>
);

/** The components of the operation's frozen manifest; it does not change. */
const useManifestComponents = (operationUuid: string, enabled = true) =>
  useQuery({
    enabled,
    queryKey: [DR_QUERY_KEY, 'command', operationUuid],
    queryFn: () =>
      infosystemDrOperationsCommandRetrieve({
        path: { uuid: operationUuid },
      }).then(
        (response) =>
          ((response.data?.manifest as any)?.spec?.components ||
            []) as ManifestComponent[],
      ),
    staleTime: Infinity,
  });

/** How many disks the VMs of the manifest have, and their provisioned sum. */
const getManifestTotals = (manifest: ManifestComponent[] | undefined) => {
  const disks = (manifest || [])
    .filter((component) => !component.type || component.type === 'vm')
    .flatMap((component) => component.disks || []);
  return {
    disks: disks.length,
    bytes: disks.some((disk) => disk.sizeGiB !== undefined)
      ? disks.reduce((sum, disk) => sum + (disk.sizeGiB || 0) * GIB, 0)
      : null,
  };
};

/** The disks and their provisioned size in all, for a summary line. */
const ManifestTotals: FC<{ manifest: ManifestComponent[] | undefined }> = ({
  manifest,
}) => {
  const totals = getManifestTotals(manifest);
  if (!totals.disks) return null;
  return (
    <span data-testid="dr-expected-total">
      {totals.disks === 1
        ? translate('1 disk')
        : translate('{count} disks', { count: totals.disks })}
      {totals.bytes !== null && (
        <>
          {' · '}
          {translate('provisioned:')} <Provisioned bytes={totals.bytes} />
        </>
      )}
    </span>
  );
};

/**
 * An operation opened: its stages, its VMs with their disks, and on request
 * every event the executor reported.
 */
export const OperationDetails: FC<{ row: DrOperation }> = ({ row }) => {
  const now = useNow(isActive(row));
  const manifest = useManifestComponents(row.uuid);
  const [showEvents, setShowEvents] = useState(false);
  const vms = useMemo(
    () => buildVmRows(row, manifest.data || [], now),
    [row, manifest.data, now],
  );
  const stages = row.timing?.stages || [];
  return (
    <div className="flex flex-col gap-5 p-4" data-testid="dr-operation-details">
      {manifest.data && (
        <p className="mb-0 text-sm text-secondary">
          <ManifestTotals manifest={manifest.data} />
          {vms.length > 0 &&
            ` · ${translate('{done} of {total} disks done', {
              done: vms.reduce((sum, vm) => sum + vm.disksDone, 0),
              total: vms.reduce((sum, vm) => sum + vm.disksTotal, 0),
            })}`}
        </p>
      )}
      <Section title={translate('Stages')}>
        {stages.length ? (
          <StagesTable stages={stages} now={now} />
        ) : (
          <p className="mb-0 text-sm text-tertiary">
            {translate('No stage has started yet.')}
          </p>
        )}
      </Section>
      <Section title={translate('VMs')}>
        {manifest.isLoading ? (
          <LoadingSpinner />
        ) : vms.length ? (
          <VmTable rows={vms} />
        ) : (
          <p className="mb-0 text-sm text-tertiary">
            {translate('The operation names no VM.')}
          </p>
        )}
      </Section>
      {/* The events are read only once shown. */}
      <Collapsible open={showEvents} onOpenChange={setShowEvents}>
        <CollapsibleTrigger asChild>
          <BaseButton
            variant="text-primary"
            size="sm"
            label={
              showEvents ? translate('Hide events') : translate('Show events')
            }
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2">
          <TimelineTable operation={row} />
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
};
