import { describe, expect, it } from 'vitest';
import type { OfferingLintFinding } from 'waldur-js-client';

import {
  countBySeverity,
  formatSuggestion,
  getCodeLabel,
  getSectionOf,
  groupBySection,
} from './lintLabels';

describe('formatSuggestion', () => {
  it.each([
    [
      'availability_in_text',
      { availability: 97.5, window: 'month', measured: 'business hours' },
      'Availability 97.5% per month, measured in business hours',
    ],
    ['availability_in_text', { availability: 99.9 }, 'Availability 99.9%'],
    ['rto_in_text', { hours: 8 }, 'Restore time 8 h'],
    ['rpo_in_text', { hours: 0.5 }, 'Data loss up to 0.5 h'],
    [
      'response_time_in_text',
      { next_business_day: true },
      'Next business day response',
    ],
    ['response_time_in_text', { hours: 4 }, 'Response time 4 h'],
    ['support_hours_in_text', { support_hours: '24/7' }, 'Support hours: 24/7'],
    ['backup_retention_in_text', { retention_days: 30 }, 'Retention 30 days'],
    [
      'certification_in_text',
      { certifications: ['ISO 27001', 'E-ITS'] },
      'Certifications: ISO 27001, E-ITS',
    ],
    ['lead_time_in_text', { days: 14 }, 'Delivery 14 days'],
  ])('%s %j → %s', (code, suggestion, expected) => {
    expect(formatSuggestion(code, suggestion)).toBe(expected);
  });

  it('is null without a suggestion', () => {
    expect(formatSuggestion('location_in_text', {})).toBeNull();
    expect(formatSuggestion('no_site', undefined)).toBeNull();
  });
});

const finding = (code: string, severity: string): OfferingLintFinding => ({
  code,
  severity,
  message: '',
  plan_name: '',
  component_type: '',
  excerpt: '',
  suggestion: {},
});

describe('grouping', () => {
  it('puts each code in its section', () => {
    expect(getSectionOf('zero_price')).toBe('pricing');
    expect(getSectionOf('no_site')).toBe('site');
    expect(getSectionOf('rto_in_text')).toBe('descriptions');
  });

  it('orders sections and severities', () => {
    const groups = groupBySection([
      finding('rto_in_text', 'info'),
      finding('no_unit', 'warning'),
      finding('zero_price', 'error'),
      finding('no_site', 'warning'),
    ]);
    expect(groups.map((group) => group.section)).toEqual([
      'pricing',
      'site',
      'descriptions',
    ]);
    expect(groups[0].findings.map((item) => item.code)).toEqual([
      'zero_price',
      'no_unit',
    ]);
  });

  it('counts by severity', () => {
    expect(
      countBySeverity([
        finding('a', 'error'),
        finding('b', 'info'),
        finding('c', 'info'),
      ]),
    ).toEqual({ error: 1, warning: 0, info: 2 });
  });

  it('labels an unknown code readably', () => {
    expect(getCodeLabel('some_new_check')).toBe('some new check');
  });
});
