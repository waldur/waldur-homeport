import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import {
  DrPlanFinding,
  DrPlanOperation,
} from 'waldur-infosystem/src/dr/queries';
import { DrPolicy, InfosystemEnvironment } from 'waldur-js-client';
import {
  AlertItem,
  Badge,
  BadgeVariant,
  BaseButton,
  useModal,
} from 'waldur-ui';

import { lazyComponent } from '../parts';

import { TargetFitData } from './targetFit';

const FindingsDialog = lazyComponent(() =>
  import('./FindingsDialog').then((module) => ({
    default: module.FindingsDialog,
  })),
);

export interface FindingCounts {
  error: number;
  warning: number;
  info: number;
}

const GROUP_SEVERITY: Record<string, keyof FindingCounts> = {
  error: 'error',
  warning: 'warning',
  info: 'info',
};

/**
 * How many findings of each severity a plan has: its own findings by their
 * severity, each target-fit group as one (an unrestorable field an error, a
 * dropped one a warning, the rest notes), the unverified claims as one
 * note, and each manifest error as an error.
 */
export const countFindings = (
  findings: DrPlanFinding[],
  fit?: TargetFitData,
): FindingCounts => {
  const counts: FindingCounts = { error: 0, warning: 0, info: 0 };
  for (const finding of findings) {
    counts[GROUP_SEVERITY[finding.severity] ?? 'info'] += 1;
  }
  if (fit) {
    for (const group of fit.groups) {
      counts[GROUP_SEVERITY[group.variant] ?? 'info'] += 1;
    }
    if (fit.unverified > 0) counts.info += 1;
    counts.error += fit.manifestErrors.length;
  }
  return counts;
};

const COUNT_VARIANTS: Record<keyof FindingCounts, BadgeVariant> = {
  error: 'danger',
  warning: 'warning',
  info: 'neutral',
};

const describeCount = (severity: keyof FindingCounts, count: number) =>
  ({
    error:
      count === 1
        ? translate('1 error')
        : translate('{count} errors', { count }),
    warning:
      count === 1
        ? translate('1 warning')
        : translate('{count} warnings', { count }),
    info:
      count === 1 ? translate('1 note') : translate('{count} notes', { count }),
  })[severity];

const getBlockedText = (operation: DrPlanOperation) =>
  ({
    recover: translate('Recovery is blocked'),
    validate: translate('Validation is blocked'),
    failback: translate('Failback is blocked'),
  })[operation];

/**
 * The findings of a plan in one line, by severity, errors first, with the
 * way to read them all; nothing when there is none.
 */
export const FindingsSummary: FC<{
  infosystem: InfosystemEnvironment;
  policy?: DrPolicy;
  operation: DrPlanOperation;
  counts: FindingCounts;
}> = ({ infosystem, policy, operation, counts }) => {
  const { openDialog } = useModal();
  const severities = (['error', 'warning', 'info'] as const).filter(
    (severity) => counts[severity] > 0,
  );
  if (!severities.length) return null;
  return (
    <AlertItem
      variant={
        counts.error > 0 ? 'error' : counts.warning > 0 ? 'warning' : 'info'
      }
      type="floating"
      className="mb-4"
      data-testid="dr-findings-summary"
      title={
        counts.error > 0 ? getBlockedText(operation) : translate('Findings')
      }
      titleAfter={
        <span className="flex flex-wrap gap-2">
          {severities.map((severity) => (
            <Badge
              key={severity}
              variant={COUNT_VARIANTS[severity]}
              data-testid="dr-findings-count"
              data-severity={severity}
            >
              {describeCount(severity, counts[severity])}
            </Badge>
          ))}
        </span>
      }
      actions={
        <BaseButton
          variant="text-primary"
          size="sm"
          label={translate('Review findings')}
          onClick={() =>
            openDialog(FindingsDialog, {
              resolve: { infosystem, policy, operation },
              size: 'lg',
            })
          }
        />
      }
    />
  );
};
