import { describe, expect, it } from 'vitest';

import {
  getHiddenOptionKeys,
  getVisibleIfSource,
  hasNoValueForVisibility,
  omitHiddenOptionValues,
  optionValueMatches,
  splitVisibleIfField,
} from './optionVisibility';

const ACCOUNT_CHOICES = [
  'Own account',
  'Request a new account on behalf of the project',
];

const options: any = {
  velero_backups: { type: 'boolean', label: 'Velero backups' },
  velero_backups_account: {
    type: 'select_string',
    label: 'Velero account',
    choices: ACCOUNT_CHOICES,
    required: true,
    visible_if: { field: 'velero_backups', values: [true] },
  },
  bucket: {
    type: 'string',
    label: 'Bucket',
    visible_if: { field: 'velero_backups_account', values: ['Own account'] },
  },
  features: {
    type: 'select_string_multi',
    label: 'Features',
    choices: ['backup', 'monitoring', 'logging'],
  },
  retention: {
    type: 'integer',
    label: 'Retention',
    visible_if: { field: 'features', values: ['backup', 'logging'] },
  },
  plain: { type: 'string', label: 'Plain' },
};

describe('getHiddenOptionKeys', () => {
  it('hides dependent options while their parent has no value', () => {
    expect(getHiddenOptionKeys(options, {})).toEqual(
      new Set(['velero_backups_account', 'bucket', 'retention']),
    );
  });

  it('shows an option when a boolean parent is ticked', () => {
    const hidden = getHiddenOptionKeys(options, { velero_backups: true });
    expect(hidden.has('velero_backups_account')).toBe(false);
    expect(hidden.has('bucket')).toBe(true);
  });

  it('cascades hiding down a chain', () => {
    expect(
      getHiddenOptionKeys(options, {
        velero_backups: true,
        velero_backups_account: 'Own account',
      }).has('bucket'),
    ).toBe(false);
    expect(
      getHiddenOptionKeys(options, {
        velero_backups: false,
        velero_backups_account: 'Own account',
      }).has('bucket'),
    ).toBe(true);
  });

  it('shows a "show when unchecked" option on a fresh form', () => {
    const unchecked: any = {
      backups: { type: 'boolean', label: 'Backups' },
      reason: {
        type: 'string',
        label: 'Reason',
        visible_if: { field: 'backups', values: [false] },
      },
    };
    expect(getHiddenOptionKeys(unchecked, {}).has('reason')).toBe(false);
    expect(
      getHiddenOptionKeys(unchecked, { backups: true }).has('reason'),
    ).toBe(true);
  });

  it('matches a multi-select parent when any selected value is listed', () => {
    expect(
      getHiddenOptionKeys(options, { features: ['monitoring', 'logging'] }).has(
        'retention',
      ),
    ).toBe(false);
    expect(
      getHiddenOptionKeys(options, { features: ['monitoring'] }).has(
        'retention',
      ),
    ).toBe(true);
  });

  it('hides options with unknown or cyclic references', () => {
    const broken: any = {
      a: { type: 'boolean', visible_if: { field: 'b', values: [true] } },
      b: { type: 'boolean', visible_if: { field: 'a', values: [true] } },
      c: { type: 'boolean', visible_if: { field: 'missing', values: [true] } },
    };
    expect(getHiddenOptionKeys(broken, { a: true, b: true })).toEqual(
      new Set(['a', 'b', 'c']),
    );
  });

  it('returns an empty set for options without rules', () => {
    expect(getHiddenOptionKeys({ plain: options.plain }, {}).size).toBe(0);
    expect(getHiddenOptionKeys(undefined, {}).size).toBe(0);
  });
});

describe('optionValueMatches', () => {
  it('accepts string forms of booleans', () => {
    expect(optionValueMatches(options.velero_backups, 'true', [true])).toBe(
      true,
    );
    expect(optionValueMatches(options.velero_backups, false, [true])).toBe(
      false,
    );
  });

  it('treats a missing boolean as unchecked', () => {
    for (const missing of [undefined, null]) {
      expect(optionValueMatches(options.velero_backups, missing, [false])).toBe(
        true,
      );
      expect(optionValueMatches(options.velero_backups, missing, [true])).toBe(
        false,
      );
    }
  });

  it('does not match a select without a value', () => {
    expect(
      optionValueMatches(options.velero_backups_account, undefined, [
        'Own account',
      ]),
    ).toBe(false);
  });

  it('accepts select option objects', () => {
    expect(
      optionValueMatches(
        options.velero_backups_account,
        { value: 'Own account' },
        ['Own account'],
      ),
    ).toBe(true);
  });
});

describe('omitHiddenOptionValues', () => {
  it('drops values of hidden options and keeps the rest', () => {
    expect(
      omitHiddenOptionValues(options, {
        name: 'cluster',
        velero_backups: false,
        velero_backups_account: 'Own account',
      }),
    ).toEqual({ name: 'cluster', velero_backups: false });
  });

  it('returns the same object when nothing is hidden', () => {
    const values = { plain: 'x' };
    expect(omitHiddenOptionValues({ plain: options.plain }, values)).toBe(
      values,
    );
  });
});

describe('rules on a key inside a cluster option', () => {
  const options = {
    k8s_cluster: { type: 'k8s_cluster_config', label: 'Cluster' },
    longhorn_backups: {
      type: 'boolean',
      label: 'Longhorn backups',
      visible_if: { field: 'k8s_cluster.install_longhorn', values: [true] },
    },
  } as any;

  it('shows the option while the key matches', () => {
    expect(
      getHiddenOptionKeys(options, {
        k8s_cluster: { install_longhorn: true },
      }),
    ).toEqual(new Set());
  });

  it('hides it when the key is false or absent, or the cluster missing', () => {
    [
      { k8s_cluster: { install_longhorn: false } },
      { k8s_cluster: {} },
      {},
    ].forEach((values) =>
      expect(getHiddenOptionKeys(options, values)).toEqual(
        new Set(['longhorn_backups']),
      ),
    );
  });

  it('reads a flag sent as text or a number', () => {
    expect(
      getHiddenOptionKeys(options, {
        k8s_cluster: { install_longhorn: 'true' },
      }),
    ).toEqual(new Set());
    expect(
      getHiddenOptionKeys(options, { k8s_cluster: { install_longhorn: 0 } }),
    ).toEqual(new Set(['longhorn_backups']));
  });

  it('splits a dotted field unless an option has that name', () => {
    expect(
      splitVisibleIfField('k8s_cluster.install_longhorn', options),
    ).toEqual({ name: 'k8s_cluster', keys: ['install_longhorn'] });
    expect(splitVisibleIfField('a.b', { 'a.b': {} } as any)).toEqual({
      name: 'a.b',
      keys: [],
    });
    expect(splitVisibleIfField('nope.key', options)).toEqual({ keys: [] });
  });

  it('reads the key as its own option for the rule editor', () => {
    expect(getVisibleIfSource('k8s_cluster.install_longhorn', options)).toEqual(
      { type: 'boolean', label: 'Cluster: Longhorn installed' },
    );
    expect(getVisibleIfSource('k8s_cluster.topology', options)).toMatchObject({
      type: 'select_string',
      choices: ['1-datacenter', '3-datacenter'],
    });
    expect(getVisibleIfSource('k8s_cluster.unknown', options)).toBeUndefined();
  });
});

describe('rules on whether an option has a value', () => {
  const uuid = '9f0e1ab6c0a64b0bb8b8b1fd4f1a1e7a';
  const withReference: any = {
    platform: { type: 'resource_reference', label: 'Platform' },
    cluster: {
      type: 'k8s_cluster_config',
      label: 'Cluster',
      required: true,
      visible_if: { field: 'platform', operator: 'not_empty' },
    },
  };

  it('hides the cluster until a resource is selected', () => {
    for (const platform of [undefined, null, []]) {
      expect(getHiddenOptionKeys(withReference, { platform })).toEqual(
        new Set(['cluster']),
      );
    }
    expect(getHiddenOptionKeys(withReference, { platform: [uuid] })).toEqual(
      new Set(),
    );
  });

  it('counts false and 0 as values, blank text and empty objects as none', () => {
    expect(hasNoValueForVisibility(false)).toBe(false);
    expect(hasNoValueForVisibility(0)).toBe(false);
    expect(hasNoValueForVisibility('x')).toBe(false);
    expect(hasNoValueForVisibility([{ uuid }])).toBe(false);
    expect(hasNoValueForVisibility({ value: 'a' })).toBe(false);
    for (const value of ['', '  ', [], {}, null, undefined]) {
      expect(hasNoValueForVisibility(value)).toBe(true);
    }
  });

  it('ignores the values of a "has a value" rule', () => {
    const rule: any = {
      first: { type: 'string' },
      second: {
        type: 'string',
        visible_if: { field: 'first', operator: 'not_empty', values: ['y'] },
      },
    };
    expect(getHiddenOptionKeys(rule, { first: 'x' })).toEqual(new Set());
  });

  it('hides the option while the option it depends on is hidden', () => {
    const chain: any = {
      enabled: { type: 'boolean' },
      first: {
        type: 'string',
        visible_if: { field: 'enabled', values: [true] },
      },
      second: {
        type: 'string',
        visible_if: { field: 'first', operator: 'not_empty' },
      },
    };
    expect(getHiddenOptionKeys(chain, { enabled: false, first: 'x' })).toEqual(
      new Set(['first', 'second']),
    );
    expect(getHiddenOptionKeys(chain, { enabled: true, first: 'x' })).toEqual(
      new Set(),
    );
  });

  it('reads a rule with the in operator as one without', () => {
    const explicit: any = {
      backups: { type: 'boolean' },
      account: {
        type: 'string',
        visible_if: { field: 'backups', operator: 'in', values: [true] },
      },
    };
    expect(getHiddenOptionKeys(explicit, { backups: true })).toEqual(new Set());
    expect(getHiddenOptionKeys(explicit, { backups: false })).toEqual(
      new Set(['account']),
    );
  });

  it('hides an option whose rule has an unknown operator or names a key', () => {
    const odd: any = {
      first: { type: 'string' },
      second: {
        type: 'string',
        visible_if: { field: 'first', operator: 'gt' },
      },
      cluster: { type: 'k8s_cluster_config' },
      third: {
        type: 'string',
        visible_if: { field: 'cluster.topology', operator: 'not_empty' },
      },
    };
    expect(
      getHiddenOptionKeys(odd, {
        first: 'x',
        cluster: { topology: '3-datacenter' },
      }),
    ).toEqual(new Set(['second', 'third']));
  });
});
