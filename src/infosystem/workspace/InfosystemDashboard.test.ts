import { describe, expect, it } from 'vitest';

import { formatKindCounts } from './InfosystemDashboard';

describe('formatKindCounts', () => {
  it('counts components by kind in a fixed order', () => {
    expect(formatKindCounts(['external', 'bound', 'bound', 'planned'])).toBe(
      '2 bound, 1 planned, 1 external',
    );
  });

  it('counts components shared from another infosystem too', () => {
    expect(formatKindCounts(['bound', 'reference'])).toBe('1 bound, 1 shared');
  });

  it('is empty without components', () => {
    expect(formatKindCounts([])).toBe('');
  });
});
