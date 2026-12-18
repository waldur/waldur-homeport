import { describe, expect, it } from 'vitest';
import type { OfferingLintFinding } from 'waldur-js-client';

import {
  countBySeverity,
  getCodeLabel,
  getSectionOf,
  groupBySection,
} from './lintLabels';

const finding = (code: string, severity: string): OfferingLintFinding => ({
  code,
  severity,
  message: '',
  plan_name: '',
  component_type: '',
});

describe('grouping', () => {
  it('puts each code in its section', () => {
    expect(getSectionOf('one_time_without_amount')).toBe('pricing');
    expect(getSectionOf('no_site')).toBe('site');
    expect(getSectionOf('some_new_check')).toBe('pricing');
  });

  it('orders sections and severities', () => {
    const groups = groupBySection([
      finding('future_price_differs', 'info'),
      finding('no_unit', 'warning'),
      finding('one_time_without_amount', 'error'),
      finding('no_site', 'warning'),
    ]);
    expect(groups.map((group) => group.section)).toEqual(['pricing', 'site']);
    expect(groups[0].findings.map((item) => item.code)).toEqual([
      'one_time_without_amount',
      'no_unit',
      'future_price_differs',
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

  it('labels a known code and an unknown one readably', () => {
    expect(getCodeLabel('plan_unit_mismatch')).toBe('Plan unit mismatch');
    expect(getCodeLabel('some_new_check')).toBe('some new check');
  });
});
