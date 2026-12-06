import { describe, expect, it } from 'vitest';

import {
  getMoveResult,
  getOptionRowKeys,
  normalizeOptionsOrder,
} from './optionOrder';

// `order` mixes groups the way an offering edited over time does: the order
// form shows Main first, then Networking, then Storage.
const options: any = {
  order: ['disk', 'name', 'vpn', 'backups', 'account', 'subnet', 'size'],
  options: {
    name: { type: 'string', label: 'Name' },
    backups: { type: 'boolean', label: 'Backups' },
    account: {
      type: 'string',
      label: 'Account',
      visible_if: { field: 'backups', values: [true] },
    },
    size: { type: 'integer', label: 'Size' },
    disk: { type: 'integer', label: 'Disk', group: 'storage' },
    vpn: { type: 'boolean', label: 'VPN', group: 'networking' },
    subnet: {
      type: 'string',
      label: 'Subnet',
      group: 'networking',
      visible_if: { field: 'vpn', values: [true] },
    },
  },
};

describe('getOptionRowKeys', () => {
  it('lists order inputs by group, then by order', () => {
    expect(getOptionRowKeys(options, 'options')).toEqual([
      'name',
      'backups',
      'account',
      'size',
      'vpn',
      'subnet',
      'disk',
    ]);
  });

  it('keeps the order of resource options', () => {
    expect(getOptionRowKeys(options, 'resource_options')).toEqual(
      options.order,
    );
  });

  it('lists nothing for an offering without options', () => {
    expect(getOptionRowKeys(undefined, 'options')).toEqual([]);
  });
});

describe('getMoveResult', () => {
  it('moves an input past the previous input of its group', () => {
    expect(getMoveResult(options, 'options', 'size', 'up')).toEqual({
      order: ['disk', 'name', 'vpn', 'backups', 'size', 'account', 'subnet'],
    });
  });

  it('moves an input past the next input of its group, across other groups', () => {
    // vpn, in Networking, sits between name and backups in `order` and
    // keeps its place.
    expect(getMoveResult(options, 'options', 'name', 'down')).toEqual({
      order: ['disk', 'vpn', 'backups', 'name', 'account', 'subnet', 'size'],
    });
  });

  it('does not move an input out of its group', () => {
    expect(getMoveResult(options, 'options', 'vpn', 'up')).toEqual({
      reason: 'This is the first input of its group.',
    });
    expect(getMoveResult(options, 'options', 'size', 'down')).toEqual({
      reason: 'This is the last input of its group.',
    });
    expect(getMoveResult(options, 'options', 'disk', 'down').reason).toBe(
      'This is the last input of its group.',
    );
  });

  it('does not move an input above the input its rule depends on', () => {
    expect(getMoveResult(options, 'options', 'account', 'up')).toEqual({
      reason:
        'It must stay after Backups, which its "Show only when" rule depends on.',
    });
  });

  it('does not move an input below one whose rule depends on it', () => {
    expect(getMoveResult(options, 'options', 'backups', 'down')).toEqual({
      reason:
        'It must stay before Account, whose "Show only when" rule depends on it.',
    });
  });

  it('does not move past a dependent of another group in between', () => {
    // a and b are neighbours in Main; x, in Networking, sits between them in
    // `order` and depends on a, so a cannot move after it.
    const crossGroup: any = {
      order: ['a', 'x', 'b'],
      options: {
        a: { type: 'boolean', label: 'A' },
        x: {
          type: 'string',
          label: 'X',
          group: 'networking',
          visible_if: { field: 'a', values: [true] },
        },
        b: { type: 'string', label: 'B' },
      },
    };
    expect(getMoveResult(crossGroup, 'options', 'a', 'down')).toEqual({
      reason:
        'It must stay before X, whose "Show only when" rule depends on it.',
    });
    expect(getMoveResult(crossGroup, 'options', 'b', 'up')).toEqual({
      order: ['b', 'a', 'x'],
    });
  });

  it('offers only moves that fix a rule the saved order already breaks', () => {
    const broken: any = {
      order: ['account', 'backups', 'size'],
      options: {
        backups: { type: 'boolean', label: 'Backups' },
        account: {
          type: 'string',
          label: 'Account',
          visible_if: { field: 'backups', values: [true] },
        },
        size: { type: 'integer', label: 'Size' },
      },
    };
    // The server checks every rule on each save, so it would refuse this.
    expect(getMoveResult(broken, 'options', 'size', 'up')).toEqual({
      reason:
        'Fix the "Show only when" rule of Account first: the input it depends on must come before it.',
    });
    expect(getMoveResult(broken, 'options', 'account', 'down')).toEqual({
      order: ['backups', 'account', 'size'],
    });
  });

  it('names a rule whose input no longer exists', () => {
    const dangling: any = {
      order: ['a', 'b'],
      options: {
        a: {
          type: 'string',
          label: 'A',
          visible_if: { field: 'gone', values: [true] },
        },
        b: { type: 'string', label: 'B' },
      },
    };
    expect(getMoveResult(dangling, 'options', 'b', 'up').reason).toBe(
      'Fix the "Show only when" rule of A first: the input it depends on no longer exists.',
    );
  });

  it('checks a move against the order the server stores', () => {
    // The server drops the repeated key and adds the missing input.
    const data: any = {
      order: ['name', 'size', 'name'],
      options: {
        name: { type: 'string', label: 'Name' },
        size: { type: 'integer', label: 'Size' },
        zone: { type: 'string', label: 'Zone' },
      },
    };
    expect(getMoveResult(data, 'options', 'zone', 'up')).toEqual({
      order: ['name', 'zone', 'size'],
    });
  });

  it('names resource options as options at the ends of the list', () => {
    expect(
      getMoveResult(options, 'resource_options', 'disk', 'up').reason,
    ).toBe('This is the first option.');
    expect(
      getMoveResult(options, 'resource_options', 'size', 'down').reason,
    ).toBe('This is the last option.');
  });

  it('reads a rule on a key inside a cluster option', () => {
    const cluster: any = {
      order: ['k8s', 'storage_class'],
      options: {
        k8s: { type: 'k8s_cluster_config', label: 'Cluster' },
        storage_class: {
          type: 'string',
          label: 'Storage class',
          visible_if: { field: 'k8s.install_longhorn', values: [true] },
        },
      },
    };
    expect(getMoveResult(cluster, 'options', 'storage_class', 'up')).toEqual({
      reason:
        'It must stay after Cluster, which its "Show only when" rule depends on.',
    });
  });
});

describe('normalizeOptionsOrder', () => {
  it('drops repeated and unknown keys and adds missing options after the input their rule depends on', () => {
    const data: any = {
      order: ['name', 'name', 'gone'],
      options: {
        name: { type: 'string', label: 'Name' },
        a_detail: {
          type: 'string',
          label: 'Detail',
          visible_if: { field: 'z_toggle', values: [true] },
        },
        z_toggle: { type: 'boolean', label: 'Toggle' },
      },
    };
    expect(normalizeOptionsOrder(data).order).toEqual([
      'name',
      'z_toggle',
      'a_detail',
    ]);
  });

  it('leaves data without options alone', () => {
    expect(normalizeOptionsOrder(undefined)).toBeUndefined();
  });
});
