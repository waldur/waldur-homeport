import { FC, useEffect, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { getRoleLabel } from 'waldur-infosystem';
import {
  AvailabilityAnalysis,
  AvailabilityComponent,
  ExclusionReason,
  formatPercent,
  getComponentDetailLines,
  getExclusionReasonLabel,
} from 'waldur-infosystem/src/analysis/availability';
import { Formula } from 'waldur-infosystem/src/analysis/Formula';
import {
  Column,
  createClientPaginatedFetcher,
  renderFieldOrDash,
  Table,
  useTable,
} from 'waldur-table';
import { Badge } from 'waldur-ui';

const countCopies = (row: AvailabilityComponent) =>
  row.sites.reduce((sum, site) => sum + site.resources.length, 0);

/** "2 (1 required)". */
const formatCopies = (row: AvailabilityComponent) =>
  translate('{count} ({required} required)', {
    count: countCopies(row),
    required: row.required_count || 1,
  });

const formatSites = (row: AvailabilityComponent) =>
  row.sites.map((site) => site.site).join(', ');

const formatValue = (value: number | null) =>
  value === null || value === undefined
    ? translate('Unknown')
    : formatPercent(value);

/** Why a component is off the path, from its row or the excluded list. */
const getReason = (
  row: AvailabilityComponent,
  excluded: Map<string, ExclusionReason>,
) => row.exclusion_reason || excluded.get(row.name);

const isOnPath = (row: AvailabilityComponent, path: string[]) =>
  row.on_path ?? path.includes(row.name);

const formatOnPath = (
  row: AvailabilityComponent,
  availability: AvailabilityAnalysis,
  excluded: Map<string, ExclusionReason>,
) => {
  if (isOnPath(row, availability.path)) return translate('Yes');
  const reason = getReason(row, excluded);
  return reason ? getExclusionReasonLabel(reason) : translate('No');
};

const getExportFields = () => [
  translate('Component'),
  translate('Role'),
  translate('On path'),
  translate('Copies'),
  translate('Sites'),
  translate('Pool (P)'),
  translate('Availability (with its site)'),
  translate('Limiting'),
];

/** The per-site breakdown of a component, and its worked formula. */
const SiteBreakdown: FC<{ row: AvailabilityComponent }> = ({ row }) => (
  <div className="flex flex-col gap-3 p-4" data-testid="site-breakdown">
    {row.sites.length ? (
      <ul className="mb-0 ps-0 list-none flex flex-col gap-2">
        {row.sites.map((site) => (
          <li key={site.site} className="text-sm">
            <div className="font-medium text-secondary">
              {translate('Site {site}: {value}', {
                site: site.site,
                value: formatValue(site.value),
              })}
            </div>
            <div className="text-tertiary">
              {translate('The site itself: {value}', {
                value: formatValue(site.site_value),
              })}
              {' · '}
              {site.resources
                .map(
                  (resource) =>
                    `${resource.name} (${[
                      resource.offering,
                      formatValue(resource.value),
                    ]
                      .filter(Boolean)
                      .join(', ')})`,
                )
                .join(', ')}
            </div>
          </li>
        ))}
      </ul>
    ) : (
      <p className="mb-0 text-sm text-tertiary">
        {translate('No resource in a known site.')}
      </p>
    )}
    <Formula lines={getComponentDetailLines(row)} />
  </div>
);

/**
 * Every component with what it adds to the availability: whether it is on
 * the service path, its copies and sites, and its own figure.
 */
export const CalculationTable: FC<{
  infosystemUuid: string;
  availability: AvailabilityAnalysis;
}> = ({ infosystemUuid, availability }) => {
  const rows = availability.components;
  const excluded = useMemo(
    () =>
      new Map(availability.excluded.map((item) => [item.name, item.reason])),
    [availability.excluded],
  );
  const tableProps = useTable({
    table: `InfosystemAvailability-${infosystemUuid}`,
    fetchData: createClientPaginatedFetcher(rows),
    exportFields: getExportFields,
    exportRow: (row: AvailabilityComponent) => [
      row.name,
      row.role ? getRoleLabel(row.role) : '',
      formatOnPath(row, availability, excluded),
      formatCopies(row),
      formatSites(row),
      row.pool_value === undefined ? '' : formatValue(row.pool_value),
      formatValue(row.value),
      row.name === availability.limiting_component ? translate('Yes') : '',
    ],
  });
  // The fetcher closes over the rows: fetch again when they change.
  useEffect(() => {
    tableProps.fetch();
  }, [rows]);

  const columns = useMemo<Column<AvailabilityComponent>[]>(
    () => [
      {
        id: 'component',
        title: translate('Component'),
        render: ({ row }) => <span className="font-medium">{row.name}</span>,
      },
      {
        id: 'role',
        title: translate('Role'),
        render: ({ row }) =>
          renderFieldOrDash(row.role ? getRoleLabel(row.role) : null),
      },
      {
        id: 'on_path',
        title: translate('On path'),
        render: ({ row }) =>
          isOnPath(row, availability.path) ? (
            translate('Yes')
          ) : (
            <span className="text-tertiary">
              {formatOnPath(row, availability, excluded)}
            </span>
          ),
      },
      {
        id: 'copies',
        title: translate('Copies'),
        render: ({ row }) => formatCopies(row),
      },
      {
        id: 'sites',
        title: translate('Sites'),
        render: ({ row }) => renderFieldOrDash(formatSites(row)),
      },
      {
        id: 'pool',
        title: translate('Pool (P)'),
        render: ({ row }) =>
          renderFieldOrDash(
            row.pool_value === undefined ? null : formatValue(row.pool_value),
          ),
      },
      {
        id: 'availability',
        title: translate('Availability (with its site)'),
        render: ({ row }) => (
          <span className="inline-flex flex-wrap items-center gap-2">
            {formatValue(row.value)}
            {row.name === availability.limiting_component && (
              <Badge variant="danger">{translate('Limiting')}</Badge>
            )}
          </span>
        ),
      },
    ],
    [availability, excluded],
  );

  return (
    <Table<AvailabilityComponent>
      {...tableProps}
      title={translate('Calculation')}
      columns={columns}
      enableExport
      verboseName={translate('components')}
      hasPagination={false}
      minHeight="auto"
      // Rows already in memory: asking again finds nothing new.
      placeholderHasRetry={false}
      hideRefresh
      expandableRow={({ row }) => <SiteBreakdown row={row} />}
    />
  );
};
