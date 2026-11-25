import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { FC, useEffect, useMemo, useRef, useState } from 'react';
import {
  DrOperation,
  DrProgressDetail,
  DrStageTiming,
  infosystemDrOperationsCommandRetrieve,
} from 'waldur-js-client';

import { Badge, Progress, Tooltip } from 'waldur-ui';

import {
  formatDateTimeWithSeconds,
  formatDayMonthTime,
  formatTime,
  parseDate,
} from '@/core/dateUtils';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { formatFilesize } from '@/core/utils';
import { translate } from '@/i18n';
import { formatDurationText } from '@/property/formats/measure';
import { createClientPaginatedFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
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

/** The disk index in an artifact path: 2 of `snapshots/vm/x/disk-2`. */
const diskIndex = (artifact: string) => {
  const match = /disk-(\d+)$/.exec(artifact);
  return match ? Number(match[1]) : -1;
};

/**
 * Whether an artifact is a disk image, not one of the files beside it
 * (`disk-0.meta.json`, the manifest, the index).
 */
const isDiskArtifact = (artifact: string | null | undefined) =>
  Boolean(artifact) && diskIndex(artifact) >= 0;

/**
 * What the executor's item counter counts, said as such. A backup counts
 * the disks it reads; a validation the files of the package it checks,
 * then its checks; a verify stage its checks. Only disks are called disks.
 */
const describeItems = (operation: DrOperation, detail: DrProgressDetail) => {
  if (!detail.itemsTotal) return null;
  const done = detail.itemsDone ?? 0;
  const total = detail.itemsTotal;
  if (
    operation.stage === 'verify' ||
    (operation.operation === 'validate' && !detail.artifact)
  ) {
    return translate('Checks: {done} of {total}', { done, total });
  }
  if (operation.operation === 'validate') {
    return translate('Checking the package: {done} of {total} files', {
      done,
      total,
    });
  }
  if (!detail.artifact || isDiskArtifact(detail.artifact)) {
    return translate('disk {current} of {total}', {
      // itemsDone counts the finished disks; the current one is next.
      current: Math.min(done + 1, total),
      total,
    });
  }
  return translate('{done} of {total} files', { done, total });
};

/**
 * What the operation does now, in one line: `is-web-1 · disk-0 · reading
 * 3.2 GB of 10 GB · disk 4 of 7` while a backup reads a disk, `Checking
 * the package: 11 of 19 files · disk-0.meta.json` while a validation
 * checks the package.
 */
const describeProgress = (operation: DrOperation) => {
  const detail = operation.progress_detail;
  if (!detail) return null;
  const items = describeItems(operation, detail);
  if (operation.operation === 'validate') {
    const parts = [
      items,
      detail.component,
      detail.artifact && shortArtifact(detail.artifact),
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : null;
  }
  const parts = [
    detail.component,
    detail.artifact && shortArtifact(detail.artifact),
    detail.step && describeStep(detail),
    items,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

/**
 * What the operation does now, from each disk's own latest step: the one
 * disk in flight as `is-web-1 · disk-0 · reading 3.2 GB of 10 GB · disk 4
 * of 7`, several as `3 disks in progress, 2 of 7 done`. The latest event
 * alone would jump between disks read at once. Only disk images count as
 * disks: the files beside them do not. A validation checks files and runs
 * checks rather than moving disks, so its latest event says what it does.
 */
const describeCurrent = (operation: DrOperation, manifestDisks?: number) => {
  if (operation.operation === 'validate') return describeProgress(operation);
  // Without the manifest, a backup's item counter is its disk count; no
  // other operation's counter counts disks.
  const total =
    manifestDisks ||
    (operation.operation === 'backup'
      ? operation.progress_detail?.itemsTotal
      : undefined);
  const artifacts = (operation.timing?.artifacts || []).filter((artifact) =>
    isDiskArtifact(artifact.artifact),
  );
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
  return describeProgress(operation);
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
    ? describeCurrent(row, getManifestTotals(manifest.data).disks)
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

/**
 * A table over rows held in memory, as any other list: refetched quietly
 * when the rows change, so it stays put while the operation is followed.
 */
const useRowsInTable = <T,>(table: string, rows: T[]) => {
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const tableProps = useTable<T>({
    table,
    fetchData: (request) =>
      createClientPaginatedFetcher(rowsRef.current)(request),
  });
  useEffect(() => {
    tableProps.fetch(true);
  }, [rows]);
  return tableProps;
};

const getStageLabel = (stage: string) =>
  ({
    snapshot: translate('Snapshot'),
    'artifact-capture': translate('Artifact capture'),
    upload: translate('Upload'),
    restore: translate('Restore'),
    verify: translate('Verify'),
    cleanup: translate('Cleanup'),
  })[stage] ?? stage;

const StagesTable: FC<{
  operationUuid: string;
  stages: DrStageTiming[];
  now: number;
}> = ({ operationUuid, stages, now }) => {
  const tableProps = useRowsInTable(
    `InfosystemDrOperationStages-${operationUuid}`,
    stages,
  );
  const columns = useMemo<Column<DrStageTiming>[]>(
    () => [
      {
        title: translate('Stage'),
        render: ({ row }) => getStageLabel(row.stage),
      },
      {
        title: translate('Started'),
        render: ({ row }) => formatDateTimeWithSeconds(row.started_at),
      },
      {
        title: translate('Finished'),
        render: ({ row }) =>
          row.finished_at
            ? formatDateTimeWithSeconds(row.finished_at)
            : renderFieldOrDash(null),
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
    ],
    // The runtime of a running stage ticks.
    [now],
  );
  return (
    <Table<DrStageTiming>
      {...tableProps}
      columns={columns}
      title={translate('Stages')}
      verboseName={translate('stages')}
      hasActionBar={false}
      hasPagination={false}
      // A few rows: no room kept for more.
      minHeight="auto"
      placeholderHasRetry={false}
      emptyMessage={translate('No stage has started yet.')}
      rowKey="stage"
    />
  );
};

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
  // The disks alone: the files beside them are no disk of a VM.
  const artifacts = (operation.timing?.artifacts || []).filter((artifact) =>
    isDiskArtifact(artifact.artifact),
  );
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

/** How much of a disk being read is read, as a bar; else nothing. */
const DiskProgress: FC<{ disk: DiskRow }> = ({ disk }) =>
  disk.status === 'running' && (disk.bytesTotal || disk.expectedBytes) ? (
    <Progress
      className="min-w-32 max-w-80"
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
  ) : null;

/** The disks of a VM, opened from its row. */
const DisksTable: FC<{ vm: VmRow; operationUuid: string }> = ({
  vm,
  operationUuid,
}) => {
  const tableProps = useRowsInTable(
    `InfosystemDrOperationDisks-${operationUuid}-${vm.name}`,
    vm.disks,
  );
  const columns = useMemo<Column<DiskRow>[]>(
    () => [
      { title: translate('Disk'), render: ({ row }) => row.name },
      {
        title: translate('Status'),
        render: ({ row }) => <StatusBadge status={row.status} />,
      },
      {
        title: translate('Step'),
        className: 'min-w-48',
        render: ({ row }) => (
          <span className="flex flex-col gap-1" data-testid="dr-disk">
            <span>
              {row.status === 'done' && row.bytes !== null
                ? translate('{size} stored', { size: formatBytes(row.bytes) })
                : renderFieldOrDash(row.step)}
            </span>
            <DiskProgress disk={row} />
          </span>
        ),
      },
      {
        title: translate('Size'),
        render: ({ row }) =>
          row.expectedBytes === null ? (
            renderFieldOrDash(null)
          ) : (
            <Provisioned bytes={row.expectedBytes} />
          ),
      },
      {
        title: translate('Runtime'),
        render: ({ row }) => (
          <span className="tabular-nums">
            {renderFieldOrDash(formatSeconds(row.seconds))}
          </span>
        ),
      },
    ],
    [],
  );
  return (
    <div className="p-2" data-testid="dr-disks">
      <Table<DiskRow>
        {...tableProps}
        columns={columns}
        title={translate('Disks of {name}', { name: vm.name })}
        verboseName={translate('disks')}
        hasActionBar={false}
        hasPagination={false}
        minHeight="auto"
        placeholderHasRetry={false}
        rowKey="artifact"
      />
    </div>
  );
};

const VmTable: FC<{ rows: VmRow[]; operationUuid: string }> = ({
  rows,
  operationUuid,
}) => {
  const tableProps = useRowsInTable(
    `InfosystemDrOperationVms-${operationUuid}`,
    rows,
  );
  const columns = useMemo<Column<VmRow>[]>(
    () => [
      { title: translate('Component'), render: ({ row }) => row.name },
      {
        title: translate('Status'),
        render: ({ row }) => <StatusBadge status={row.status} />,
      },
      {
        title: translate('Disks'),
        render: ({ row }) =>
          translate('{done} of {total}', {
            done: row.disksDone,
            total: row.disksTotal,
          }),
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
        title: translate('Stored'),
        render: ({ row }) =>
          row.bytes ? formatBytes(row.bytes) : renderFieldOrDash(null),
      },
      {
        title: translate('Runtime'),
        render: ({ row }) => (
          <span className="tabular-nums">
            {renderFieldOrDash(formatSeconds(row.seconds))}
          </span>
        ),
      },
    ],
    [],
  );
  return (
    <Table<VmRow>
      {...tableProps}
      columns={columns}
      title={translate('VMs')}
      verboseName={translate('VMs')}
      hasActionBar={false}
      hasPagination={false}
      // A few rows: no room kept for more.
      minHeight="auto"
      placeholderHasRetry={false}
      rowKey="name"
      emptyMessage={translate('The operation names no VM.')}
      expandableRow={({ row }) => (
        <DisksTable vm={row} operationUuid={operationUuid} />
      )}
    />
  );
};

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
  const vms = useMemo(
    () => buildVmRows(row, manifest.data || [], now),
    [row, manifest.data, now],
  );
  const stages = useMemo(() => row.timing?.stages || [], [row.timing]);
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
      {isActive(row) && (
        <p className="mb-0 flex flex-wrap gap-x-4 text-sm text-secondary">
          {describeCurrent(row, getManifestTotals(manifest.data).disks)}
          <EtaCell row={row} />
        </p>
      )}
      <div data-testid="dr-stages">
        <StagesTable operationUuid={row.uuid} stages={stages} now={now} />
      </div>
      <div data-testid="dr-vms">
        {manifest.isLoading ? (
          <LoadingSpinner />
        ) : (
          <VmTable rows={vms} operationUuid={row.uuid} />
        )}
      </div>
    </div>
  );
};
