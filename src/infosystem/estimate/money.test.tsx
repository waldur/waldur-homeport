import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { formatComponentCount, formatResourceCount } from '../plural';

import { formatMonthlyEffect, signed } from './ResourcePanels';
import { getUsageAdded } from './scenario';
import { SuggestionCard } from './SuggestionCard';

const suggestion = (monthly: string | null, plusUsage: boolean) =>
  ({
    kind: 'redundancy',
    key: 'k-1',
    title: 'archive has no copy on another site',
    detail: 'Add a copy of agency-archive',
    component_uuid: 'c-1',
    resource_uuid: 'r-1',
    changes: [{ action: 'copy' }],
    monthly_difference: monthly,
    yearly_difference: null,
    effective_month: null,
    plan_description: '',
    plus_usage: plusUsage,
  }) as any;

describe('money in the infosystem plan', () => {
  it('puts a real minus sign, or a plus, before the currency', () => {
    expect(signed('-1202.64')).toBe('−€1,202.64');
    expect(signed(-1202.64)).toBe('−€1,202.64');
    expect(signed('203')).toBe('+€203.00');
    expect(signed(0)).toBe('€0.00');
    expect(signed(null)).toBeNull();
    // Not the hyphen of a plain negative number.
    expect(signed(-5)).not.toContain('-');
  });

  it('never shows a change billed by usage alone as free', () => {
    expect(formatMonthlyEffect('0.00', true)).toBe('Billed by usage');
    expect(formatMonthlyEffect('12.5', true)).toBe(
      '+€12.50 / month plus usage',
    );
    expect(formatMonthlyEffect('-12.5', false)).toBe('−€12.50 / month');
    expect(formatMonthlyEffect(0, false)).toBe('€0.00 / month');
  });

  it('finds the added or switched resources billed by usage', () => {
    const resource = (status: string, usage: number) =>
      ({
        status,
        usage_components: Array.from({ length: usage }, (_, i) => ({
          type: `t${i}`,
        })),
      }) as any;
    const added = resource('added', 1);
    const switched = resource('switched', 2);
    expect(
      getUsageAdded([
        added,
        switched,
        resource('added', 0),
        resource('unchanged', 1),
        resource('resized', 1),
      ]),
    ).toEqual([added, switched]);
  });

  it('labels a usage-only suggestion "Billed by usage"', () => {
    renderWithProviders(
      <SuggestionCard
        suggestion={suggestion('0.00', true)}
        applied={false}
        concealed={false}
      />,
    );
    expect(screen.getByTestId('suggestion-effect')).toHaveTextContent(
      /^Billed by usage$/,
    );
    expect(screen.queryByText(/€0\.00/)).not.toBeInTheDocument();
  });

  it('adds "plus usage" to a fixed part on one line', () => {
    renderWithProviders(
      <SuggestionCard
        suggestion={suggestion('-1592', true)}
        applied={false}
        concealed={false}
      />,
    );
    expect(screen.getByTestId('suggestion-effect')).toHaveTextContent(
      '−€1,592.00 / month plus usage',
    );
  });

  it('counts in the singular for one', () => {
    expect(formatResourceCount(1)).toBe('1 resource');
    expect(formatResourceCount(0)).toBe('0 resources');
    expect(formatResourceCount(2)).toBe('2 resources');
    expect(formatComponentCount(1)).toBe('1 component');
    expect(formatComponentCount(3)).toBe('3 components');
  });
});
