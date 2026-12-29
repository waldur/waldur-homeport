import { describe, expect, it } from 'vitest';

import {
  getOptionGroup,
  getOptionGroupKeys,
  getOptionGroupLabel,
  OPTION_GROUPS,
} from './optionGroups';

describe('option groups', () => {
  it('reads a missing or unknown group as main', () => {
    expect(getOptionGroup({})).toBe('main');
    expect(getOptionGroup({ group: 'kubernetes' })).toBe('main');
    expect(getOptionGroup(undefined)).toBe('main');
    expect(getOptionGroup({ group: 'billing' })).toBe('billing');
  });

  it('lists the groups that hold inputs, in their order', () => {
    const options: any = {
      order: ['notes', 'name', 'flavor', 'key', 'size'],
      options: {
        notes: { type: 'string', group: 'advanced' },
        name: { type: 'string' },
        flavor: { type: 'string', group: 'compute' },
        key: { type: 'string', group: 'credentials' },
        size: { type: 'string', group: 'compute' },
      },
    };

    expect(getOptionGroupKeys(options)).toEqual([
      { group: 'main', keys: ['name'] },
      { group: 'compute', keys: ['flavor', 'size'] },
      { group: 'credentials', keys: ['key'] },
      { group: 'advanced', keys: ['notes'] },
    ]);
  });

  it('gives an offering without groups a single main group', () => {
    expect(
      getOptionGroupKeys({
        order: ['a', 'b'],
        options: { a: { type: 'string' }, b: { type: 'string' } },
      } as any),
    ).toEqual([{ group: 'main', keys: ['a', 'b'] }]);
  });

  it('labels every group', () => {
    expect(OPTION_GROUPS).toHaveLength(11);
    expect(getOptionGroupLabel('access')).toBe('Access configuration');
    expect(getOptionGroupLabel('compute')).toBe('Cluster / Compute');
  });
});
