import { describe, expect, it } from 'vitest';

import { getFieldStates } from '../configuration/projectDetailsFields';

import {
  collectChanges,
  conflictsOf,
  followVersions,
  savedVersions,
} from './versionedSave';

const q = (uuid: string, extra = {}) => ({
  uuid,
  question_type: 'text_input',
  existing_answer: null,
  ...extra,
});
const answered = (uuid: string, answer_data: unknown, modified = 't1') =>
  q(uuid, { existing_answer: { answer_data, modified } });

const initial = {
  name: 'Batteries',
  description: '',
  project_summary: 'Old',
  science_fields: [{ sub_domain: 'physics', share: 100 }],
  contact_emails: undefined,
  requested_duration_months: null,
  compliance_a: 'Aims',
  compliance_b: null,
};
const questions = [answered('a', 'Aims'), q('b')];

const collect = (values: object, extra = {}) =>
  collectChanges({
    values: { ...initial, ...values },
    initialValues: initial,
    versions: savedVersions(initial, questions),
    questions,
    fieldStates: getFieldStates(undefined, true),
    proposal: initial,
    ...extra,
  });

describe('collectChanges', () => {
  it('sends nothing while nothing changed', () => {
    expect(collect({})).toEqual({
      fields: [],
      details: undefined,
      answers: [],
    });
  });

  it('sends only what changed, with what it replaces', () => {
    expect(
      collect({
        project_summary: 'New',
        requested_duration_months: 6,
        compliance_a: 'Better aims',
        compliance_b: 'First',
      }),
    ).toEqual({
      fields: [
        'project_summary',
        'requested_duration_months',
        'compliance_a',
        'compliance_b',
      ],
      details: {
        project_summary: 'New',
        requested_duration_months: 6,
        expected: { project_summary: 'Old', requested_duration_months: null },
      },
      answers: [
        {
          question_uuid: 'a',
          answer_data: 'Better aims',
          expected_modified: 't1',
        },
        { question_uuid: 'b', answer_data: 'First', expected_modified: null },
      ],
    });
  });

  it('clears a text emptied in the form, which the form then drops', () => {
    expect(collect({ project_summary: undefined }).details).toEqual({
      project_summary: '',
      expected: { project_summary: 'Old' },
    });
  });

  it('clears an answer emptied in the form', () => {
    expect(collect({ compliance_a: undefined }).answers).toEqual([
      { question_uuid: 'a', answer_data: null, expected_modified: 't1' },
    ]);
  });

  it('leaves out a science field not finished', () => {
    const row = { sub_domain: null, share: '' };
    expect(
      collect({ science_fields: [...initial.science_fields, row] }).fields,
    ).toEqual([]);
  });

  it('leaves out what is held back, and sends the rest', () => {
    const changes = collect(
      {
        name: '',
        project_summary: 'New',
        compliance_a: 'X',
        compliance_b: 'Y',
      },
      { isHeldBack: (field) => ['name', 'compliance_a'].includes(field) },
    );
    expect(changes.fields).toEqual(['project_summary', 'compliance_b']);
  });

  it('sends a suggestion only once touched, or on Submit', () => {
    const suggested = [q('b', { autofill_value: 'Ann' })];
    const start = { ...initial, compliance_b: 'Ann' };
    const given = {
      initialValues: start,
      questions: suggested,
      versions: savedVersions(start, suggested),
    };
    const saved = (answer_data: unknown) => [
      { question_uuid: 'b', answer_data, expected_modified: null },
    ];
    expect(collect({ compliance_b: 'Ann' }, given).answers).toEqual([]);
    expect(
      collect({ compliance_b: 'Ann' }, { ...given, withSuggestions: true })
        .answers,
    ).toEqual(saved('Ann'));
    expect(collect({ compliance_b: '' }, given).answers).toEqual(saved(null));
  });
});

describe('followVersions', () => {
  const theirs = {
    ...initial,
    project_summary: 'Theirs',
    compliance_a: 'Theirs',
  };
  const readAgain = [answered('a', 'Theirs', 't2'), q('b')];
  const follow = (values: object) =>
    followVersions(
      savedVersions(initial, questions),
      savedVersions(theirs, readAgain),
      { ...theirs, ...values },
      theirs,
      readAgain,
    );

  it('keeps the version the user changed when a newer one is read', () => {
    const versions = follow({ project_summary: 'Mine', compliance_a: 'Mine' });
    expect(versions.project_summary).toEqual({ value: 'Old' });
    expect(versions.compliance_a).toEqual({ value: 'Aims', modified: 't1' });
  });

  it('so a save names the version the user saw, not the newer one', () => {
    const values = { ...theirs, project_summary: 'Mine', compliance_a: 'Mine' };
    const changes = collectChanges({
      values,
      initialValues: theirs,
      versions: follow(values),
      questions: readAgain,
      fieldStates: getFieldStates(undefined, true),
      proposal: initial,
    });
    expect(changes.details?.expected).toEqual({ project_summary: 'Old' });
    expect(changes.answers[0].expected_modified).toBe('t1');
  });

  it('takes the newer version of a field left alone', () => {
    const versions = follow({});
    expect(versions.project_summary).toEqual({ value: 'Theirs' });
    expect(versions.compliance_a).toEqual({ value: 'Theirs', modified: 't2' });
  });
});

describe('conflictsOf', () => {
  it('reads both endpoints, as the form holds the values', () => {
    expect(
      conflictsOf({
        data: {
          conflicts: [
            { field: 'name', value: 'Theirs', saved_by_name: 'Ann' },
            {
              field: 'science_fields',
              value: [{ sub_domain: 'physics', share: 40, domain_name: 'x' }],
              saved_by_name: null,
            },
          ],
        },
      }),
    ).toEqual([
      { field: 'name', current: { value: 'Theirs' }, savedBy: 'Ann' },
      {
        field: 'science_fields',
        current: { value: [{ sub_domain: 'physics', share: 40 }] },
        savedBy: undefined,
      },
    ]);
    expect(
      conflictsOf({
        data: {
          conflicts: [
            {
              question_uuid: 'a',
              existing_answer: {
                answer_data: 'Theirs',
                modified: 't2',
                user_name: 'Ann',
              },
            },
            { question_uuid: 'b', existing_answer: null },
          ],
        },
      }),
    ).toEqual([
      {
        field: 'compliance_a',
        current: { value: 'Theirs', modified: 't2' },
        savedBy: 'Ann',
      },
      { field: 'compliance_b', current: { value: null, modified: null } },
    ]);
  });

  it('is nothing for any other refusal', () => {
    expect(conflictsOf({ data: { name: ['Locked.'] } })).toBeUndefined();
    expect(conflictsOf(new TypeError('Failed to fetch'))).toBeUndefined();
  });
});
