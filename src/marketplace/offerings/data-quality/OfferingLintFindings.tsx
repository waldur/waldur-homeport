import { FC, useMemo } from 'react';
import { OfferingLintFinding } from 'waldur-js-client';

import { Badge, NoResult } from 'waldur-ui';

import { LoadingErred } from '@/core/LoadingErred';
import { LoadingSpinner } from '@/core/LoadingSpinner';
import { translate } from '@/i18n';
import { SimpleTable } from '@/table/SimpleTable';
import { Column } from '@/table/types';
import { renderFieldOrDash } from '@/table/utils';

import {
  countBySeverity,
  formatSuggestion,
  getCodeLabel,
  getSectionLabel,
  getSeverityLabel,
  getSeverityVariant,
  groupBySection,
  SEVERITY_ORDER,
} from './lintLabels';
import { useOfferingLint } from './useOfferingLint';

export const SeverityBadge: FC<{ severity: string; count?: number }> = ({
  severity,
  count,
}) => (
  <Badge variant={getSeverityVariant(severity)}>
    {count === undefined
      ? getSeverityLabel(severity)
      : `${getSeverityLabel(severity)}: ${count}`}
  </Badge>
);

const FindingDetails: FC<{ finding: OfferingLintFinding }> = ({ finding }) => {
  const suggestion = formatSuggestion(finding.code, finding.suggestion);
  return (
    <div className="flex flex-col gap-1">
      <span>{finding.message}</span>
      {finding.excerpt && (
        <q className="text-sm text-tertiary italic">{finding.excerpt}</q>
      )}
      {suggestion && (
        <span className="text-sm">
          {translate('Suggested value: {value}', { value: suggestion })}
        </span>
      )}
    </div>
  );
};

/** The findings of one offering's data-quality check, by section. */
export const OfferingLintFindings: FC<{ offeringUuid: string }> = ({
  offeringUuid,
}) => {
  const { data, isLoading, isError, refetch } = useOfferingLint(offeringUuid);
  const columns = useMemo<Column<OfferingLintFinding>[]>(
    () => [
      {
        title: translate('Severity'),
        render: ({ row }) => <SeverityBadge severity={row.severity} />,
      },
      {
        title: translate('Check'),
        render: ({ row }) => getCodeLabel(row.code),
      },
      {
        title: translate('Plan / component'),
        render: ({ row }) =>
          renderFieldOrDash(
            [row.plan_name, row.component_type].filter(Boolean).join(' / '),
          ),
      },
      {
        title: translate('Finding'),
        render: ({ row }) => <FindingDetails finding={row} />,
      },
    ],
    [],
  );

  if (isLoading) return <LoadingSpinner />;
  if (isError || !data) return <LoadingErred loadData={refetch} />;

  if (!data.findings.length) {
    return (
      <NoResult
        title={translate('No findings')}
        message={translate('The offering passes every data-quality check.')}
        noAction
      />
    );
  }

  const counts = countBySeverity(data.findings);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {SEVERITY_ORDER.map((severity) => (
          <SeverityBadge
            key={severity}
            severity={severity}
            count={counts[severity]}
          />
        ))}
      </div>
      {groupBySection(data.findings).map((group) => (
        <section key={group.section}>
          <h4 className="mb-2">{getSectionLabel(group.section)}</h4>
          <SimpleTable<OfferingLintFinding>
            columns={columns}
            rows={group.findings}
          />
        </section>
      ))}
    </div>
  );
};
