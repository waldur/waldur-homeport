import { ARRAY_ERROR, FormApi, getIn } from 'final-form';

import { translate } from '@/i18n';

import { FeedbackAudienceRule, FeedbackUserKind } from '../types';

/** How a collector's or survey's audience reads in a list: its rule count. */
export const formatRuleCount = (count = 0) =>
  count === 1 ? translate('1 rule') : translate('{count} rules', { count });

/** A rule's conditions, keyed as the API names them. */
export type ConditionKind = Exclude<keyof FeedbackAudienceRule, 'uuid'>;

/**
 * One condition as the editor holds it: a kind picked from a list and its
 * values. A new row has no kind yet, which the API's object form cannot hold.
 */
interface ConditionRow {
  kind?: ConditionKind;
  value?: any;
}

export interface RuleRow {
  uuid?: string;
  conditions: ConditionRow[];
}

/** In the order the kind picker lists them: who, then where, then profile. */
export const CONDITION_KINDS: ConditionKind[] = [
  'roles',
  'customers',
  'offerings',
  'users',
  'user_kinds',
  'user_email_patterns',
  'user_affiliations',
  'user_identity_sources',
  'user_nationalities',
  'user_organization_types',
  'user_assurance_levels',
];

export const USER_KINDS: FeedbackUserKind[] = ['regular', 'staff', 'support'];

const isEmpty = (value: unknown) =>
  value === undefined || (Array.isArray(value) && value.length === 0);

export const fromAudienceRules = (rules: FeedbackAudienceRule[] = []) =>
  rules.map((rule): RuleRow => ({
    uuid: rule.uuid,
    conditions: CONDITION_KINDS.filter((kind) => !isEmpty(rule[kind])).map(
      (kind) => ({ kind, value: rule[kind] }),
    ),
  }));

/** Rows without a kind or a value are left out, as they match nothing. */
export const toAudienceRules = (rows: RuleRow[] = []) =>
  rows
    .map((row) => {
      const rule: FeedbackAudienceRule = row.uuid ? { uuid: row.uuid } : {};
      // Removing a rule's last condition leaves it with none at all.
      (row.conditions ?? []).forEach(({ kind, value }) => {
        if (kind && !isEmpty(value)) {
          (rule as any)[kind] = value;
        }
      });
      return rule;
    })
    .filter((rule) => Object.keys(rule).some((key) => key !== 'uuid'));

/**
 * Sets a condition's kind. The values picked for the old kind mean nothing to
 * the new one (roles are not user kinds), so they are cleared.
 */
export const setConditionKind = (
  form: FormApi<any>,
  name: string,
  kind: ConditionKind,
) => {
  if (getIn(form.getState().values, `${name}.kind`) === kind) {
    return;
  }
  form.batch(() => {
    form.change(`${name}.kind`, kind);
    form.change(`${name}.value`, undefined);
  });
};

/** Whether the kind picker of a new condition would offer anything. */
export const canAddCondition = (
  taken: ConditionKind[],
  isOffered: (kind: ConditionKind) => boolean,
) => CONDITION_KINDS.some((kind) => !taken.includes(kind) && isOffered(kind));

/**
 * The message of a field array's own validator. In the form's `errors`
 * final-form keeps it on the array under ARRAY_ERROR, not as a string.
 */
export const getArrayError = (error: unknown): string | undefined =>
  typeof error === 'string' ? error : (error as any)?.[ARRAY_ERROR];
