import type {
  OfferingLintFinding,
  FindingSeverityEnum,
} from 'waldur-js-client';

import type { BadgeVariant } from 'waldur-ui';

import { translate } from '@/i18n';

export type LintSeverity = FindingSeverityEnum;

export type LintSection = 'pricing' | 'site';

export const SEVERITY_ORDER: LintSeverity[] = ['error', 'warning', 'info'];

const SECTION_ORDER: LintSection[] = ['pricing', 'site'];

const SITE_CODES = new Set(['no_site']);

/** A code this list does not know is shown with the pricing findings. */
export const getSectionOf = (code: string): LintSection =>
  SITE_CODES.has(code) ? 'site' : 'pricing';

export const getSectionLabel = (section: LintSection) =>
  ({
    pricing: translate('Pricing & billing'),
    site: translate('Site'),
  })[section];

export const getSeverityLabel = (severity: string) =>
  ({
    error: translate('Error'),
    warning: translate('Warning'),
    info: translate('Info'),
  })[severity] ?? severity;

const SEVERITY_VARIANTS: Record<string, BadgeVariant> = {
  error: 'danger',
  warning: 'warning',
  info: 'info',
};

export const getSeverityVariant = (severity: string): BadgeVariant =>
  SEVERITY_VARIANTS[severity] ?? 'neutral';

export const getCodeLabel = (code: string) =>
  ({
    no_site: translate('No site'),
    monthly_package_as_usage: translate('Monthly package billed on usage'),
    no_unit: translate('No unit'),
    one_time_without_amount: translate('One-time charge without amount'),
    plan_unit_mismatch: translate('Plan unit mismatch'),
    future_price_differs: translate('Future price differs'),
  })[code] ?? code.replace(/_/g, ' ');

export const countBySeverity = (findings: OfferingLintFinding[]) => {
  const counts: Record<LintSeverity, number> = {
    error: 0,
    warning: 0,
    info: 0,
  };
  findings.forEach((finding) => {
    if (finding.severity in counts) counts[finding.severity]++;
  });
  return counts;
};

/** Findings by section, sections and findings in a stable reading order. */
export const groupBySection = (findings: OfferingLintFinding[]) =>
  SECTION_ORDER.map((section) => ({
    section,
    findings: findings
      .filter((finding) => getSectionOf(finding.code) === section)
      .sort(
        (a, b) =>
          SEVERITY_ORDER.indexOf(a.severity as LintSeverity) -
          SEVERITY_ORDER.indexOf(b.severity as LintSeverity),
      ),
  })).filter((group) => group.findings.length > 0);
