import { describe, expect, it } from 'vitest';

import {
  getDependentOptions,
  getVisibleIfCandidates,
  validateOptionForm,
} from './validation';

describe('Option form validation', () => {
  describe('internal name', () => {
    const context = {
      options: {
        order: ['storage'],
        options: { storage: { type: 'integer', label: 'Storage' } },
      } as any,
    };

    it('refuses a name another option already has', () => {
      expect(
        validateOptionForm(
          { name: 'storage', type: { value: 'integer' } },
          context,
        ).name,
      ).toBeTruthy();
    });

    it('lets an option keep its own name', () => {
      expect(
        validateOptionForm(
          { name: 'storage', type: { value: 'integer' } },
          { ...context, optionKey: 'storage' },
        ).name,
      ).toBeUndefined();
    });
  });

  describe('inode multiplier validation', () => {
    const allValuesOK = {
      type: { value: 'storage_folder_manager' },
      storage_folder_config: {
        inode_soft_multiplier: '1000',
        inode_hard_multiplier: '1000',
      },
    };
    const allValuesInvalid = {
      type: { value: 'storage_folder_manager' },
      storage_folder_config: {
        inode_soft_multiplier: '2000',
        inode_hard_multiplier: '1000',
      },
    };

    it('returns error when hard multiplier is less than soft multiplier', () => {
      const result = validateOptionForm(allValuesInvalid);
      expect(result).toEqual({
        storage_folder_config: {
          inode_hard_multiplier:
            'Hard inode multiplier cannot be less than soft inode multiplier',
        },
      });
    });

    it('returns empty object when hard multiplier is equal to soft multiplier', () => {
      const result = validateOptionForm(allValuesOK);
      expect(result).toEqual({});
    });

    it('returns empty object when hard multiplier is greater than soft multiplier', () => {
      const allValuesGreater = {
        ...allValuesOK,
        storage_folder_config: {
          inode_soft_multiplier: '1000',
          inode_hard_multiplier: '3000',
        },
      };
      const result = validateOptionForm(allValuesGreater);
      expect(result).toEqual({});
    });

    it('returns empty object when not storage_folder_manager type', () => {
      const result = validateOptionForm({ type: { value: 'other' } });
      expect(result).toEqual({});
    });
  });

  describe('visible_if rule', () => {
    const options: any = {
      order: ['kind', 'backups', 'features', 'account', 'size'],
      options: {
        kind: { type: 'string', label: 'Kind' },
        backups: { type: 'boolean', label: 'Backups' },
        features: {
          type: 'select_string_multi',
          label: 'Features',
          choices: ['a', 'b'],
        },
        account: {
          type: 'select_string',
          label: 'Account',
          choices: ['own', 'new'],
        },
        size: { type: 'integer', label: 'Size' },
      },
    };
    const context = { options, optionKey: 'account' };
    const validate = (visible_if, ctx: any = context) =>
      validateOptionForm({ type: { value: 'string' }, visible_if }, ctx);

    it('offers only earlier options', () => {
      expect(getVisibleIfCandidates(options, 'account')).toEqual([
        'kind',
        'backups',
        'features',
      ]);
      expect(getVisibleIfCandidates(options, 'kind')).toEqual([]);
      // A new option is appended, so every option is earlier.
      expect(getVisibleIfCandidates(options)).toEqual([
        'kind',
        'backups',
        'features',
        'account',
        'size',
      ]);
      expect(getVisibleIfCandidates(undefined)).toEqual([]);
    });

    it('does not offer a sum or a secret', () => {
      const withSecret: any = {
        order: ['total', 'password', 'platform', 'cluster'],
        options: {
          total: { type: 'component_sum' },
          password: { type: 'secret' },
          platform: { type: 'resource_reference' },
          cluster: { type: 'k8s_cluster_config' },
        },
      };
      expect(getVisibleIfCandidates(withSecret)).toEqual([
        'platform',
        'cluster',
        'cluster.install_longhorn',
        'cluster.topology',
      ]);
    });

    it('accepts a "has a value" rule on any earlier option but a boolean', () => {
      for (const field of ['kind', 'features']) {
        expect(validate({ field, operator: 'not_empty' })).toEqual({});
      }
    });

    it('refuses a "has a value" rule on a boolean', () => {
      // An untouched switch sends nothing, an unticked one sends false.
      expect(
        validate({ field: 'backups', operator: 'not_empty' }).visible_if,
      ).toEqual({
        field: 'A boolean option can only be checked for given values.',
      });
    });

    it('needs no values for a "has a value" rule', () => {
      expect(
        validate({ field: 'kind', operator: 'not_empty', values: [] }),
      ).toEqual({});
    });

    it('checks only a boolean or a select for given values', () => {
      expect(validate({ field: 'kind', values: ['x'] }).visible_if).toEqual({
        field:
          'Only a boolean or select option can be checked for given values.',
      });
    });

    it('accepts a missing rule', () => {
      expect(validate(undefined)).toEqual({});
    });

    it('accepts valid rules', () => {
      expect(validate({ field: 'backups', values: [true] })).toEqual({});
      expect(validate({ field: 'features', values: ['a', 'b'] })).toEqual({});
    });

    it('requires a referenced option', () => {
      expect(validate({ values: [true] }).visible_if.field).toBeDefined();
    });

    it('rejects unknown and later options', () => {
      for (const field of ['missing', 'size', 'account']) {
        for (const operator of [undefined, 'not_empty']) {
          expect(
            validate({ field, operator, values: ['own'] }).visible_if.field,
          ).toBe(
            'The option must be an earlier option that can decide whether this one is shown.',
          );
        }
      }
    });

    it('requires at least one value', () => {
      expect(validate({ field: 'backups', values: [] }).visible_if).toEqual({
        values: 'Select at least one value.',
      });
    });

    it('rejects values that do not fit the referenced option', () => {
      const error = {
        values: 'Values must be valid for the selected option.',
      };
      expect(
        validate({ field: 'backups', values: ['true'] }).visible_if,
      ).toEqual(error);
      expect(validate({ field: 'features', values: ['c'] }).visible_if).toEqual(
        error,
      );
      expect(
        validate({ field: 'features', values: [true] }).visible_if,
      ).toEqual(error);
    });
  });

  describe('options that other rules depend on', () => {
    const options: any = {
      order: ['backups', 'account', 'reason', 'tier', 'size'],
      options: {
        backups: { type: 'boolean', label: 'Backups' },
        account: {
          type: 'string',
          label: 'Account',
          visible_if: { field: 'backups', values: [true] },
        },
        reason: {
          type: 'string',
          visible_if: { field: 'backups', values: [false] },
        },
        tier: {
          type: 'select_string',
          label: 'Tier',
          choices: ['basic', 'premium'],
        },
        size: {
          type: 'integer',
          label: 'Size',
          visible_if: { field: 'tier', values: ['premium'] },
        },
      },
    };
    const message =
      'Remove the "Show only when" rule from: Account, reason first.';

    it('lists dependent options', () => {
      expect(getDependentOptions(options, 'backups').map((d) => d.key)).toEqual(
        ['account', 'reason'],
      );
      expect(getDependentOptions(options, 'size')).toEqual([]);
      expect(getDependentOptions(undefined, 'size')).toEqual([]);
    });

    it('blocks a type change that breaks dependent rules', () => {
      const context = { options, optionKey: 'backups' };
      expect(
        validateOptionForm({ type: { value: 'string' } }, context).dependents,
      ).toBe(message);
      expect(
        validateOptionForm(
          { type: { value: 'select_string' }, choices: 'true, false' },
          context,
        ).dependents,
      ).toBe(message);
      expect(
        validateOptionForm({ type: { value: 'boolean' } }, context),
      ).toEqual({});
    });

    it('blocks removing a choice that a rule refers to', () => {
      const context = { options, optionKey: 'tier' };
      expect(
        validateOptionForm(
          { type: { value: 'select_string' }, choices: 'basic' },
          context,
        ).dependents,
      ).toBe('Remove the "Show only when" rule from: Size first.');
      expect(
        validateOptionForm(
          { type: { value: 'select_string_multi' }, choices: 'premium, gold' },
          context,
        ),
      ).toEqual({});
    });

    it('keeps a "has a value" rule valid for any type but a sum, a secret or a boolean', () => {
      const withReference: any = {
        order: ['platform', 'cluster'],
        options: {
          platform: { type: 'resource_reference', label: 'Platform' },
          cluster: {
            type: 'k8s_cluster_config',
            label: 'Cluster',
            visible_if: { field: 'platform', operator: 'not_empty' },
          },
        },
      };
      const context = { options: withReference, optionKey: 'platform' };
      for (const type of ['string', 'integer']) {
        expect(validateOptionForm({ type: { value: type } }, context)).toEqual(
          {},
        );
      }
      for (const type of ['secret', 'component_sum', 'boolean']) {
        expect(
          validateOptionForm({ type: { value: type } }, context).dependents,
        ).toBe('Remove the "Show only when" rule from: Cluster first.');
      }
    });

    it('does not check dependents of a new option', () => {
      expect(
        validateOptionForm({ type: { value: 'string' } }, { options }),
      ).toEqual({});
    });
  });

  describe('pattern validation', () => {
    const withPattern = (values) =>
      validateOptionForm({ type: { value: 'string' }, ...values });

    it('accepts a valid pattern with a message', () => {
      expect(
        withPattern({ pattern: '[a-z]+', pattern_error: 'Letters only' }),
      ).toEqual({});
    });

    it('rejects a pattern that does not compile', () => {
      expect(withPattern({ pattern: '[a-z' })).toHaveProperty('pattern');
    });

    it('rejects a pattern only Python understands', () => {
      expect(withPattern({ pattern: '(?P<name>x)' })).toHaveProperty('pattern');
    });

    it('rejects a pattern longer than 500 characters', () => {
      expect(withPattern({ pattern: 'a'.repeat(501) })).toHaveProperty(
        'pattern',
      );
    });

    it('rejects an error message without a pattern', () => {
      expect(withPattern({ pattern_error: 'Letters only' })).toHaveProperty(
        'pattern_error',
      );
    });

    it('rejects a default value that does not match', () => {
      expect(withPattern({ pattern: '[a-z]+', default: 'ABC' })).toHaveProperty(
        'default',
      );
      expect(withPattern({ pattern: '[a-z]+', default: 'abc' })).toEqual({});
    });

    it('checks a default without the prefix and suffix it carries', () => {
      const transform = { prefix: 'acme-', suffix: '-prod' };
      expect(
        withPattern({ pattern: '[a-z]+', default: 'acme-abc-prod', transform }),
      ).toEqual({});
      expect(
        withPattern({ pattern: '[a-z]+', default: 'acme-a-c-prod', transform }),
      ).toHaveProperty('default');
    });

    it('ignores pattern fields left on other types', () => {
      expect(
        validateOptionForm({
          type: { value: 'integer' },
          pattern: '[a-z',
          pattern_error: 'x',
        }),
      ).toEqual({});
    });
  });
});

describe('Network option policies', () => {
  const cidrOption = { type: 'cidr', label: 'Cluster network' };

  it('checks a cidr policy under default_configs', () => {
    expect(
      validateOptionForm({
        name: 'net',
        type: { value: 'cidr' },
        default_configs: { prefix_length_min: 28, prefix_length_max: 16 },
      }).default_configs,
    ).toEqual({
      prefix_length_max:
        'The largest prefix length must not be lower than the smallest.',
    });
  });

  it('lets an IPsec option keep clear of cidr options of its own set', () => {
    const context = {
      options: {
        order: ['net'],
        options: { net: cidrOption },
      } as any,
    };
    const values = (no_overlap_with) => ({
      name: 'vpn',
      type: { value: 'ipsec_vpn_config' },
      default_configs: { no_overlap_with },
    });
    expect(
      validateOptionForm(values(['net']), context).default_configs,
    ).toBeUndefined();
    expect(
      validateOptionForm(values(['other']), context).default_configs,
    ).toEqual({
      no_overlap_with: 'other: not a cidr option of this offering.',
    });
  });

  it('lets a resource IPsec option name an order cidr option', () => {
    expect(
      validateOptionForm(
        {
          name: 'vpn',
          type: { value: 'ipsec_vpn_config' },
          default_configs: { no_overlap_with: ['net'] },
        },
        {
          options: { order: [], options: {} } as any,
          orderOptions: { order: ['net'], options: { net: cidrOption } } as any,
        },
      ).default_configs,
    ).toBeUndefined();
  });

  it('checks the IPsec defaults against the allowed proposals', () => {
    expect(
      validateOptionForm({
        name: 'vpn',
        type: { value: 'ipsec_vpn_config' },
        default_configs: {
          provider_gateway_ip: 'not an address',
          phase2: {
            encryption: ['aes128'],
            defaults: { encryption: 'aes256' },
          },
        },
      }).default_configs,
    ).toEqual({
      provider_gateway_ip: 'Enter a valid IPv4 or IPv6 address.',
      phase2: {
        defaults: {
          encryption: 'The default must be one of the allowed values.',
        },
      },
    });
  });
});

describe('Secret option policies', () => {
  it('checks the lengths as the server does', () => {
    expect(
      validateOptionForm({
        name: 'psk',
        type: { value: 'secret' },
        default_configs: { min_length: 300, max_length: 255 },
      }).default_configs,
    ).toEqual({
      max_length: 'The longest length must not be lower than the shortest.',
    });
    expect(
      validateOptionForm({
        name: 'psk',
        type: { value: 'secret' },
        default_configs: { max_length: 70000 },
      }).default_configs,
    ).toEqual({ max_length: 'Enter at most 65536.' });
  });

  describe('visible_if rule on a key inside a cluster option', () => {
    const options: any = {
      order: ['k8s_cluster', 'longhorn_backups'],
      options: {
        k8s_cluster: { type: 'k8s_cluster_config', label: 'Cluster' },
        longhorn_backups: {
          type: 'boolean',
          label: 'Longhorn backups',
          visible_if: {
            field: 'k8s_cluster.install_longhorn',
            values: [true],
          },
        },
      },
    };
    const context = { options, optionKey: 'longhorn_backups' };
    const validate = (visible_if) =>
      validateOptionForm({ type: { value: 'boolean' }, visible_if }, context);

    it('offers the keys of an earlier cluster option', () => {
      expect(getVisibleIfCandidates(options, 'longhorn_backups')).toEqual([
        'k8s_cluster',
        'k8s_cluster.install_longhorn',
        'k8s_cluster.topology',
      ]);
    });

    it('checks only the whole cluster option for having a value', () => {
      expect(validate({ field: 'k8s_cluster', operator: 'not_empty' })).toEqual(
        {},
      );
      expect(
        validate({
          field: 'k8s_cluster.install_longhorn',
          operator: 'not_empty',
        }).visible_if,
      ).toEqual({
        field: 'Only a whole option can be checked for having a value.',
      });
    });

    it('accepts a flag or a choice of the key', () => {
      expect(
        validate({ field: 'k8s_cluster.install_longhorn', values: [true] }),
      ).toEqual({});
      expect(
        validate({ field: 'k8s_cluster.topology', values: ['3-datacenter'] }),
      ).toEqual({});
    });

    it('refuses values the key cannot hold', () => {
      expect(
        validate({ field: 'k8s_cluster.install_longhorn', values: ['yes'] }),
      ).toHaveProperty('visible_if.values');
      expect(
        validate({ field: 'k8s_cluster.topology', values: ['2-datacenter'] }),
      ).toHaveProperty('visible_if.values');
    });

    it('does not count a rule on an option named with a dot', () => {
      const dotted: any = {
        order: ['a', 'a.b', 'c'],
        options: {
          a: { type: 'k8s_cluster_config' },
          'a.b': { type: 'boolean' },
          c: { type: 'boolean', visible_if: { field: 'a.b', values: [true] } },
        },
      };
      expect(getDependentOptions(dotted, 'a')).toEqual([]);
      expect(getDependentOptions(dotted, 'a.b').map(({ key }) => key)).toEqual([
        'c',
      ]);
    });

    it('counts the rule as depending on the cluster option', () => {
      expect(
        getDependentOptions(options, 'k8s_cluster').map(({ key }) => key),
      ).toEqual(['longhorn_backups']);
    });

    it('keeps the rule valid only while the option stays a cluster option', () => {
      const editCluster = (type: string) =>
        validateOptionForm(
          { name: 'k8s_cluster', type: { value: type } },
          { options, optionKey: 'k8s_cluster' },
        );
      expect(editCluster('k8s_cluster_config')).not.toHaveProperty(
        'dependents',
      );
      expect(editCluster('boolean')).toHaveProperty('dependents');
    });
  });
});
