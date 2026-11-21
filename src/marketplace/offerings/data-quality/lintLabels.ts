import type { OfferingLintFinding } from 'waldur-js-client';

import type { BadgeVariant } from 'waldur-ui';

import { translate } from '@/i18n';

export type LintSeverity = 'error' | 'warning' | 'info';

export type LintSection = 'pricing' | 'site' | 'descriptions';

export const SEVERITY_ORDER: LintSeverity[] = ['error', 'warning', 'info'];

const SECTION_ORDER: LintSection[] = ['pricing', 'site', 'descriptions'];

const PRICING_CODES = new Set([
  'fee_not_one_time',
  'monthly_package_as_usage',
  'no_unit',
  'one_time_without_amount',
  'plan_unit_mismatch',
  'zero_price',
  'priced_bands',
  'no_plan_description',
  'future_price_differs',
]);

const SITE_CODES = new Set(['no_site']);

export const getSectionOf = (code: string): LintSection => {
  if (PRICING_CODES.has(code)) return 'pricing';
  if (SITE_CODES.has(code)) return 'site';
  return 'descriptions';
};

export const getSectionLabel = (section: LintSection) =>
  ({
    pricing: translate('Pricing & billing'),
    site: translate('Site'),
    descriptions: translate('Descriptions'),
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
    fee_not_one_time: translate('Fee not billed once'),
    monthly_package_as_usage: translate('Monthly package billed on usage'),
    no_unit: translate('No unit'),
    one_time_without_amount: translate('One-time charge without amount'),
    plan_unit_mismatch: translate('Plan unit mismatch'),
    zero_price: translate('Zero price'),
    priced_bands: translate('Priced bands'),
    no_plan_description: translate('No plan description'),
    future_price_differs: translate('Future price differs'),
    no_description: translate('No description'),
    placeholder_text: translate('Placeholder text'),
    availability_in_text: translate('Availability in text'),
    rto_in_text: translate('Recovery time in text'),
    rpo_in_text: translate('Recovery point in text'),
    response_time_in_text: translate('Response time in text'),
    support_hours_in_text: translate('Support hours in text'),
    backup_retention_in_text: translate('Backup retention in text'),
    location_in_text: translate('Location in text'),
    certification_in_text: translate('Certification in text'),
    lead_time_in_text: translate('Lead time in text'),
  })[code] ?? code.replace(/_/g, ' ');

const formatNumber = (value: unknown) =>
  // Never more than three decimals, and none when it is whole.
  String(Math.round(Number(value) * 1000) / 1000);

const formatWindow = (window: unknown) =>
  window === 'month'
    ? translate('per month')
    : window === 'year'
      ? translate('per year')
      : String(window);

const formatDuration = (suggestion: Record<string, unknown>) => {
  if (suggestion.next_business_day) return translate('next business day');
  if (suggestion.hours !== undefined && suggestion.hours !== null) {
    return translate('{hours} h', { hours: formatNumber(suggestion.hours) });
  }
  if (suggestion.days !== undefined && suggestion.days !== null) {
    return translate('{days} days', { days: formatNumber(suggestion.days) });
  }
  return null;
};

/**
 * What a description finding suggests recording, as one readable line, or
 * null when it suggests nothing.
 */
export const formatSuggestion = (
  code: string,
  suggestion: Record<string, unknown> | undefined,
): string | null => {
  if (!suggestion || !Object.keys(suggestion).length) return null;
  switch (code) {
    case 'availability_in_text': {
      let text = translate('Availability {value}%', {
        value: formatNumber(suggestion.availability),
      });
      if (suggestion.window) text += ` ${formatWindow(suggestion.window)}`;
      if (suggestion.measured) {
        text += `, ${translate('measured in {measured}', {
          measured: String(suggestion.measured),
        })}`;
      }
      return text;
    }
    case 'rto_in_text': {
      const duration = formatDuration(suggestion);
      return duration
        ? translate('Restore time {duration}', { duration })
        : null;
    }
    case 'rpo_in_text': {
      const duration = formatDuration(suggestion);
      return duration
        ? translate('Data loss up to {duration}', { duration })
        : null;
    }
    case 'response_time_in_text':
      if (suggestion.next_business_day) {
        return translate('Next business day response');
      }
      return formatDuration(suggestion)
        ? translate('Response time {duration}', {
            duration: formatDuration(suggestion),
          })
        : null;
    case 'support_hours_in_text':
      return translate('Support hours: {hours}', {
        hours: String(suggestion.support_hours),
      });
    case 'backup_retention_in_text':
      return translate('Retention {days} days', {
        days: formatNumber(suggestion.retention_days),
      });
    case 'certification_in_text':
      return translate('Certifications: {list}', {
        list: ((suggestion.certifications as string[]) || []).join(', '),
      });
    case 'lead_time_in_text':
      return translate('Delivery {days} days', {
        days: formatNumber(suggestion.days),
      });
    default:
      return Object.entries(suggestion)
        .map(([key, value]) => `${key}: ${String(value)}`)
        .join(', ');
  }
};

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
