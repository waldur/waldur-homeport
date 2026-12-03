import { ARRAY_ERROR, createForm } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { describe, expect, it } from 'vitest';

import {
  canAddCondition,
  CONDITION_KINDS,
  fromAudienceRules,
  getArrayError,
  RuleRow,
  setConditionKind,
  toAudienceRules,
} from './rules';

describe('audience rules', () => {
  it('turns each set condition into a row, in the picker order', () => {
    expect(
      fromAudienceRules([
        {
          uuid: 'r1',
          user_email_patterns: ['@example\\.org$'],
          roles: [{ uuid: 'pm', name: 'PROJECT.MANAGER' }],
          users: [],
        },
      ]),
    ).toEqual([
      {
        uuid: 'r1',
        conditions: [
          { kind: 'roles', value: [{ uuid: 'pm', name: 'PROJECT.MANAGER' }] },
          { kind: 'user_email_patterns', value: ['@example\\.org$'] },
        ],
      },
    ]);
  });

  it('leaves out conditions without a kind or a value, and empty rules', () => {
    expect(
      toAudienceRules([
        {
          uuid: 'r1',
          conditions: [
            { kind: 'user_kinds', value: ['staff'] },
            { kind: 'customers', value: [] },
            {},
          ],
        },
        { conditions: [{ kind: 'roles' }] },
      ]),
    ).toEqual([{ uuid: 'r1', user_kinds: ['staff'] }]);
  });

  it('reads a rule whose last condition was removed', () => {
    const form = createForm<{ audience_rules: RuleRow[] }>({
      onSubmit: () => undefined,
      mutators: { ...arrayMutators },
      initialValues: {
        audience_rules: [{ conditions: [{ kind: 'user_kinds' }] }],
      },
    });
    form.mutators.remove('audience_rules[0].conditions', 0);
    expect(toAudienceRules(form.getState().values.audience_rules)).toEqual([]);
  });

  it('round-trips a rule', () => {
    const rules = [{ uuid: 'r2', user_kinds: ['regular' as const] }];
    expect(toAudienceRules(fromAudienceRules(rules))).toEqual(rules);
  });

  it('clears the values when a condition changes kind', () => {
    const form = createForm<{ audience_rules: RuleRow[] }>({
      onSubmit: () => undefined,
      initialValues: {
        audience_rules: [
          {
            conditions: [
              {
                kind: 'roles',
                value: [{ uuid: 'pm', name: 'PROJECT.MANAGER' }],
              },
            ],
          },
        ],
      },
    });
    const name = 'audience_rules[0].conditions[0]';
    setConditionKind(form, name, 'roles');
    expect(
      form.getState().values.audience_rules[0].conditions[0].value,
    ).toEqual([{ uuid: 'pm', name: 'PROJECT.MANAGER' }]);
    setConditionKind(form, name, 'user_kinds');
    expect(form.getState().values.audience_rules[0].conditions[0]).toEqual({
      kind: 'user_kinds',
      value: undefined,
    });
    expect(toAudienceRules(form.getState().values.audience_rules)).toEqual([]);
  });

  it('offers a new condition only while the picker has a kind left', () => {
    const offered = (kind) => kind !== 'user_nationalities';
    const taken = CONDITION_KINDS.filter(offered);
    expect(canAddCondition(taken, offered)).toBe(false);
    expect(canAddCondition(taken.slice(1), offered)).toBe(true);
  });

  it('reads the message of a field array validator from the form errors', () => {
    const errors: any = [];
    errors[ARRAY_ERROR] = 'Rule 1 has no condition with a value.';
    expect(getArrayError(errors)).toBe('Rule 1 has no condition with a value.');
    expect(getArrayError('Add a rule.')).toBe('Add a rule.');
    expect(getArrayError(undefined)).toBeUndefined();
  });
});
