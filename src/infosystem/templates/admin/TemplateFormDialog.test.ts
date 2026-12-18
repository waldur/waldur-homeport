import { describe, expect, it } from 'vitest';

import { parseSizing } from './TemplateFormDialog';

describe('parseSizing', () => {
  it('reads type=amount pairs and drops the rest', () => {
    expect(parseSizing('vcpu=4, ram=8 bad storage=0')).toEqual({
      vcpu: 4,
      ram: 8,
    });
  });
});
