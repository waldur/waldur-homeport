import {
  CheckIcon,
  DownloadSimpleIcon,
  MinusIcon,
  QuestionIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { FC, ReactNode, useMemo } from 'react';
import {
  DrCheckVerdictEnum,
  DrPolicy,
  DrValidationLevel,
  DrValidationRun,
  DrValidationVerdictEnum,
  InfosystemEnvironment,
  infosystemDrValidationsCount,
  infosystemDrValidationsList,
  infosystemEnvironmentsDrValidationReportRetrieve,
} from 'waldur-js-client';

import {
  Badge,
  BadgeVariant,
  Card,
  HelpIcon,
  PropertyItem,
  PropertyList,
  Tooltip,
} from 'waldur-ui';

import { fetchResultCount, getAllPages, MAX_PAGE_SIZE } from '@/core/api';
import { formatDateTime, formatRelative } from '@/core/dateUtils';
import { saveFile } from '@/core/saveFile';
import { translate } from '@/i18n';
import { ActionItem } from '@/resource/actions/ActionItem';
import { useNotify } from '@/store/notify';
import { createFetcher } from '@/table/api';
import Table from '@/table/Table';
import { Column } from '@/table/types';
import { useTable } from '@/table/useTable';
import { renderFieldOrDash } from '@/table/utils';

import { ValidateNowAction, ValidationReportAction } from './actions';
import { Checksum } from './artifacts';
import { describeCheckName, DR_QUERY_KEY } from './labels';

const VALIDATIONS_QUERY_KEY = 'InfosystemDRValidations';

const VERDICT_VARIANTS: Record<string, BadgeVariant> = {
  passed: 'success',
  failed: 'danger',
  inconclusive: 'warning',
  skipped: 'neutral',
};

const getVerdictLabel = (
  verdict: DrValidationVerdictEnum | DrCheckVerdictEnum | string,
) =>
  ({
    passed: translate('Passed'),
    failed: translate('Failed'),
    inconclusive: translate('Inconclusive'),
    skipped: translate('Skipped'),
  })[verdict] ?? verdict;

export const VerdictBadge: FC<{ verdict: string }> = ({ verdict }) => (
  <Badge variant={VERDICT_VARIANTS[verdict] || 'neutral'}>
    {getVerdictLabel(verdict)}
  </Badge>
);

const getLevelLabel = (level: string) =>
  ({
    package: translate('Package integrity'),
    infrastructure: translate('Infrastructure'),
    connectivity: translate('Connectivity'),
    application: translate('Application'),
  })[level] ?? level;

/** Seconds as m:ss, or h:mm:ss past the hour. */
export const formatClock = (seconds: number | null | undefined) => {
  if (seconds === null || seconds === undefined) return null;
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`;
};

/**
 * The run in one line: how long the restored copy lived and whether it was
 * removed, or, for a run that did not pass, where it first went wrong.
 */
export const summarizeRun = (run: DrValidationRun) => {
  if (run.verdict !== 'passed') {
    for (const level of run.levels || []) {
      const check = (level.checks || []).find(
        (item) => item.verdict === 'failed' || item.verdict === 'inconclusive',
      );
      if (check || level.verdict !== 'passed') {
        return [
          getLevelLabel(level.level),
          check?.name && describeCheckName(check.name),
        ]
          .filter(Boolean)
          .join(' · ');
      }
    }
  }
  const parts = [];
  if (run.clone_seconds !== null && run.clone_seconds !== undefined) {
    parts.push(
      translate('clone up {duration}', {
        duration: formatClock(run.clone_seconds),
      }),
    );
  }
  if (run.torn_down === true) {
    parts.push(translate('destroyed on completion'));
  } else if (run.torn_down === false) {
    parts.push(translate('clone left running'));
  }
  return parts.join(' · ');
};

const LevelRow: FC<{ level: DrValidationLevel }> = ({ level }) => (
  <li
    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start"
    data-testid="dr-validation-level"
  >
    <div className="flex min-w-48 items-center gap-2">
      <span className="font-medium text-primary">
        {getLevelLabel(level.level)}
      </span>
      <VerdictBadge verdict={level.verdict} />
    </div>
    <div className="flex flex-1 flex-wrap gap-1.5">
      {(level.checks || []).map((check) => (
        <Tooltip
          key={check.name}
          label={[
            getVerdictLabel(check.verdict),
            check.modeAchieved &&
              translate('mode achieved: {mode}', { mode: check.modeAchieved }),
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <Badge
            variant="neutral"
            data-verdict={check.verdict}
            data-testid="dr-validation-check"
            leftIcon={
              VERDICT_ICONS[check.verdict] ?? VERDICT_ICONS.inconclusive
            }
          >
            {describeCheckName(check.name)}
          </Badge>
        </Tooltip>
      ))}
    </div>
    <span className="ms-auto tabular-nums text-sm text-tertiary">
      {renderFieldOrDash(formatClock(level.seconds))}
    </span>
  </li>
);

/** A check's verdict at a glance, beside the colour its label gives. */
const VERDICT_ICONS: Record<string, ReactNode> = {
  passed: <CheckIcon weight="bold" className="text-success" aria-hidden />,
  failed: <XIcon weight="bold" className="text-danger" aria-hidden />,
  inconclusive: (
    <QuestionIcon weight="bold" className="text-warning" aria-hidden />
  ),
  skipped: <MinusIcon weight="bold" className="text-tertiary" aria-hidden />,
};

const getVerifyHint = () =>
  translate(
    'Download the report from the package store, check its SHA-256 with sha256sum, then verify its signature with the public key whose fingerprint is shown.',
  );

/** A run opened: its levels, and the signed report that records it. */
export const ValidationRunDetails: FC<{ row: DrValidationRun }> = ({ row }) => (
  <div className="flex flex-col gap-4 p-4" data-testid="dr-validation-details">
    {row.levels?.length ? (
      <ul className="mb-0 list-none divide-y divide-secondary ps-0">
        {row.levels.map((level) => (
          <LevelRow key={level.level} level={level} />
        ))}
      </ul>
    ) : (
      <p className="mb-0 text-sm text-tertiary">
        {translate('No level has been reported for this run.')}
      </p>
    )}
    {row.report_sha256 && (
      <Card bordered className="p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
          {translate('Signed report')}
          <HelpIcon label={getVerifyHint()} />
        </div>
        <PropertyList variant="summary">
          <PropertyItem label={translate('Path')} value={row.report_path} />
          <PropertyItem
            label={translate('SHA-256')}
            value={
              <Checksum
                value={row.report_sha256}
                name={translate('report SHA-256')}
              />
            }
          />
          <PropertyItem
            label={translate('Signature')}
            value={row.signature_algorithm}
          />
          <PropertyItem
            label={translate('Key fingerprint')}
            value={
              row.public_key_fingerprint && (
                <Checksum
                  value={row.public_key_fingerprint}
                  name={translate('key fingerprint')}
                />
              )
            }
          />
        </PropertyList>
      </Card>
    )}
  </div>
);

const getColumns = (): Column<DrValidationRun>[] => [
  {
    title: translate('Run'),
    render: ({ row }) => (
      <span className="font-medium text-primary">
        {translate('Run #{number}', { number: row.number })}
        <span className="ms-2 font-normal text-tertiary">
          {formatDateTime(row.finished_at || row.started_at || row.created)}
        </span>
      </span>
    ),
  },
  {
    title: translate('Verdict'),
    render: ({ row }) => <VerdictBadge verdict={row.verdict} />,
  },
  {
    title: translate('Revision'),
    render: ({ row }) => renderFieldOrDash(row.revision),
  },
  {
    title: translate('Summary'),
    render: ({ row }) => (
      <span className="text-sm text-tertiary" data-testid="dr-run-summary">
        {renderFieldOrDash(summarizeRun(row))}
      </span>
    ),
  },
];

/** The validation history as a CSV file, as the API writes it. */
const useDownloadValidationsCsv = (infosystem: InfosystemEnvironment) => {
  const { showErrorResponse } = useNotify();
  return () =>
    infosystemDrValidationsList({
      query: { environment_uuid: infosystem.uuid, format: 'csv' },
      parseAs: 'text',
    })
      .then((response) =>
        saveFile(
          new Blob([response.data as unknown as string], {
            type: 'text/csv;charset=utf-8',
          }),
          `${infosystem.name}-dr-validations.csv`,
        ),
      )
      .catch((error) =>
        showErrorResponse(
          error,
          translate('Unable to export the validation history.'),
        ),
      );
};

/**
 * The signed validation report of a period, as the self-contained HTML the
 * API renders: returned to be shown in a sandboxed frame (`open`), or saved
 * (`download`). It is never opened as a page of the portal's own origin.
 */
export const openValidationReport = async (
  infosystem: InfosystemEnvironment,
  period: { from?: string; to?: string },
  mode: 'open' | 'download',
): Promise<string | undefined> => {
  const response = await infosystemEnvironmentsDrValidationReportRetrieve({
    path: { uuid: infosystem.uuid },
    query: period,
    parseAs: 'text',
  });
  const html = response.data as unknown as string;
  if (mode === 'open') return html;
  saveFile(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
    `${infosystem.name}-dr-validation-report.html`,
  );
  return undefined;
};

/** Every validation run of the infosystem, to find an operation's run. */
export const useValidationRuns = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, VALIDATIONS_QUERY_KEY, 'runs', infosystemUuid],
    queryFn: () =>
      getAllPages((page) =>
        infosystemDrValidationsList({
          query: {
            environment_uuid: infosystemUuid,
            page,
            page_size: MAX_PAGE_SIZE,
          },
        }),
      ),
  });

/** How many validation runs the infosystem has, for its tab. */
export const useValidationCount = (infosystemUuid: string) =>
  useQuery({
    queryKey: [DR_QUERY_KEY, VALIDATIONS_QUERY_KEY, 'count', infosystemUuid],
    queryFn: () =>
      infosystemDrValidationsCount({
        query: { environment_uuid: infosystemUuid },
      }).then(fetchResultCount),
    enabled: Boolean(infosystemUuid),
  });

/** The validation runs of the infosystem, newest first; a run opens to its levels. */
export const ValidationsTable: FC<{
  infosystem: InfosystemEnvironment;
  canRequest?: boolean;
}> = ({ infosystem, canRequest }) => {
  const filter = useMemo(
    () => ({ environment_uuid: infosystem.uuid }),
    [infosystem.uuid],
  );
  const tableProps = useTable({
    table: `InfosystemDrValidations-${infosystem.uuid}`,
    fetchData: createFetcher(infosystemDrValidationsList),
    filter,
  });
  const downloadCsv = useDownloadValidationsCsv(infosystem);
  const columns = useMemo(getColumns, []);
  return (
    <Table<DrValidationRun>
      {...tableProps}
      columns={columns}
      title={translate('Validations')}
      verboseName={translate('validation runs')}
      placeholderHasRetry={false}
      emptyMessage={translate(
        'No validation has run yet. A validation restores the newest package to a clone, checks it level by level, and tears it down.',
      )}
      expandableRow={ValidationRunDetails}
      // As on the team tables: every action in one Actions menu. The CSV
      // is the API's own, of every run, not the table's Export of the
      // columns shown.
      dropdownActions={
        <>
          {canRequest && <ValidateNowAction infosystem={infosystem} />}
          <ValidationReportAction infosystem={infosystem} />
          <ActionItem
            title={translate('Export CSV')}
            iconNode={<DownloadSimpleIcon weight="bold" />}
            action={downloadCsv}
          />
        </>
      }
    />
  );
};

/** "Last validation passed · 2 days ago", red when it did not pass. */
export const LastValidationBadge: FC<{ policy: DrPolicy }> = ({ policy }) => {
  const last = policy.last_validation;
  if (!last) {
    return (
      <Badge variant="neutral" data-testid="dr-last-validation">
        {translate('Not validated yet')}
      </Badge>
    );
  }
  const text = [
    translate('Last validation {verdict}', {
      verdict: getVerdictLabel(last.verdict).toLowerCase(),
    }),
    last.finished_at && formatRelative(last.finished_at),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Badge
      // Failed and inconclusive alike: neither shows the system recovers.
      variant={last.verdict === 'passed' ? 'success' : 'danger'}
      data-testid="dr-last-validation"
      data-state={last.verdict}
    >
      {text}
    </Badge>
  );
};
