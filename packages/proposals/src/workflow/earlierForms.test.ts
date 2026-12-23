import { describe, expect, it } from 'vitest';

import { earlierFormsOf } from './earlierForms';

const step = (uuid: string, order: number, extra: object = {}) =>
  ({
    uuid,
    name: `Step ${uuid}`,
    order,
    checklist: `form-${uuid}`,
    is_enabled: true,
    input_steps: [],
    contributor_source: 'none',
    ...extra,
  }) as any;

/** The forms offered, as "form:conditions,prefills". */
const offered = (form: string, steps: any[], applicationForm?: string) =>
  earlierFormsOf(form, steps, applicationForm).map(
    ({ uuid, conditions, prefills }) =>
      `${uuid}:${[conditions && 'conditions', prefills && 'prefills']
        .filter(Boolean)
        .join()}`,
  );

describe('earlierFormsOf', () => {
  it('offers the application form to conditions only', () => {
    expect(offered('form-a', [step('a', 0)], 'application')).toEqual([
      'application:conditions',
    ]);
    expect(offered('application', [step('a', 0)], 'application')).toEqual([]);
  });

  it('offers earlier steps, to pre-filling where they are inputs', () => {
    const steps = [
      step('a', 0),
      step('b', 1),
      step('c', 2, { input_steps: ['b'] }),
      step('d', 3),
    ];
    expect(offered('form-c', steps)).toEqual([
      'form-a:conditions',
      'form-b:conditions,prefills',
    ]);
  });

  it('leaves out steps run beside it, turned off or run per round', () => {
    expect(
      offered('form-c', [
        step('a', 0, { is_enabled: false }),
        step('r', 1, { round_scoped: true }),
        step('b', 2),
        step('c', 3, { parallel_with_previous: true }),
      ]),
    ).toEqual([]);
    expect(
      offered('form-r', [step('a', 0), step('r', 1, { round_scoped: true })]),
    ).toEqual([]);
  });

  it('leaves out a step several people answer, unless one speaks for all', () => {
    const reviews = (extra: object) =>
      offered('form-b', [
        step('a', 0, { contributor_source: 'assigned_reviewers', ...extra }),
        step('b', 1),
      ]);
    expect(reviews({})).toEqual([]);
    expect(reviews({ contributors_lead_only: true })).toEqual([
      'form-a:conditions',
    ]);
    expect(reviews({ max_contributions: 1 })).toEqual(['form-a:conditions']);
  });

  it('starts a form from an answer per offering only per offering', () => {
    const at = (extra: object) =>
      offered('form-b', [
        step('a', 0, { per_requested_offering: true }),
        step('b', 1, { input_steps: ['a'], ...extra }),
      ]);
    expect(at({})).toEqual(['form-a:conditions']);
    expect(at({ per_requested_offering: true })).toEqual([
      'form-a:conditions,prefills',
    ]);
  });

  it("does not start an applicant's form from what they cannot read", () => {
    expect(
      offered('form-b', [
        step('a', 0),
        step('b', 1, { kind: 'applicant_action', input_steps: ['a'] }),
      ]),
    ).toEqual(['form-a:conditions']);
  });

  it('offers a form two steps share only as the source of one input', () => {
    const steps = [
      step('a', 0, { checklist: 'shared' }),
      step('b', 1, { checklist: 'shared' }),
      step('c', 2, { input_steps: ['b'] }),
    ];
    expect(offered('form-c', steps)).toEqual(['shared:prefills']);
  });

  it('offers a form used at several steps what each of them may read', () => {
    expect(
      offered('shared', [
        step('a', 0),
        step('b', 1, { checklist: 'shared', input_steps: ['a'] }),
        step('c', 2),
        step('d', 3, { checklist: 'shared', input_steps: ['c'] }),
      ]),
    ).toEqual(['form-a:conditions']);
  });
});
