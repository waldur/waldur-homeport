import { describe, expect, it } from 'vitest';
import { OfferingComponent } from 'waldur-js-client';

import { formatRequestedLimits, getRequestedLines } from './requestedLines';

const components = [
  {
    type: 'cpu_hours',
    name: 'CPU Core Hours',
    measured_unit: 'hours',
    limit_period: 'total',
  },
  {
    type: 'support_hours',
    name: 'Dedicated support',
    measured_unit: 'hours',
    limit_period: 'month',
  },
  {
    type: 'gpu_hours',
    name: 'GPU Hours',
    measured_unit: 'hours',
    limit_period: 'total',
  },
] as OfferingComponent[];

describe('getRequestedLines', () => {
  it('names the components in the offering order, with their units', () => {
    expect(
      getRequestedLines(
        { gpu_hours: 25000, support_hours: 10, cpu_hours: 400000 },
        components,
      ),
    ).toEqual([
      {
        key: 'cpu_hours',
        label: 'CPU Core Hours',
        amount: 400000,
        unit: 'hours',
      },
      {
        key: 'support_hours',
        label: 'Dedicated support',
        amount: 10,
        unit: 'hours per month',
      },
      { key: 'gpu_hours', label: 'GPU Hours', amount: 25000, unit: 'hours' },
    ]);
  });

  it('keeps a component the offering no longer lists, by its type', () => {
    expect(getRequestedLines({ ram_gb: 4 }, components)).toEqual([
      { key: 'ram_gb', label: 'ram_gb', amount: 4, unit: '' },
    ]);
  });

  it('is empty without limits', () => {
    expect(getRequestedLines(null, components)).toEqual([]);
  });
});

describe('formatRequestedLimits', () => {
  it('lists each component in full for export', () => {
    expect(
      formatRequestedLimits({ cpu_hours: 400000, gpu_hours: 25 }, components),
    ).toBe('CPU Core Hours: 400,000 hours; GPU Hours: 25 hours');
  });

  it('is empty without limits', () => {
    expect(formatRequestedLimits(null, components)).toBe('');
  });
});
