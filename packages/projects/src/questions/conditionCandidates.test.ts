import { describe, expect, it } from 'vitest';

import { getConditionCandidates } from './conditionCandidates';

const GROUP = '0123456789abcdef0123456789abcdef';
const OTHER_GROUP = 'fedcba9876543210fedcba9876543210';
const SECTION = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

const question = (uuid: string, extra: Record<string, unknown> = {}) => ({
  uuid,
  url: `/questions/${uuid}/`,
  description: uuid,
  question_type: 'single_select',
  parent: null,
  section: null,
  ...extra,
});

const checklist = [
  question('top'),
  question('title', { question_type: 'title' }),
  question(SECTION, { question_type: 'section' }),
  question('in-section', { section: SECTION }),
  question(GROUP, { question_type: 'repeating_group' }),
  question('type', { parent: GROUP }),
  question('other', { parent: GROUP }),
  question(OTHER_GROUP, { question_type: 'repeating_group' }),
  question('elsewhere', { parent: OTHER_GROUP }),
];

const uuids = (candidates) => candidates.map((q) => q.uuid);

describe('getConditionCandidates', () => {
  it('offers a top-level question the other top-level answers, as before', () => {
    expect(uuids(getConditionCandidates(checklist, { uuid: 'top' }))).toEqual([
      'in-section',
      GROUP,
      OTHER_GROUP,
    ]);
  });

  it('keeps a section from depending on its own questions', () => {
    expect(uuids(getConditionCandidates(checklist, { uuid: SECTION }))).toEqual(
      ['top', GROUP, OTHER_GROUP],
    );
  });

  it("offers a group's question the top-level answers and its own row", () => {
    expect(
      uuids(
        getConditionCandidates(checklist, { uuid: 'other', parent: GROUP }),
      ),
    ).toEqual(['top', 'in-section', OTHER_GROUP, 'type']);
  });

  it('matches the group whatever the form of its UUID', () => {
    const dashed = '01234567-89ab-cdef-0123-456789abcdef';
    expect(
      uuids(
        getConditionCandidates(checklist, { uuid: 'other', parent: dashed }),
      ),
    ).toEqual(['top', 'in-section', OTHER_GROUP, 'type']);
  });

  it('offers a new question of a group the whole row', () => {
    expect(uuids(getConditionCandidates(checklist, { parent: GROUP }))).toEqual(
      ['top', 'in-section', OTHER_GROUP, 'type', 'other'],
    );
  });

  it('names the questions of the same row as such', () => {
    const candidates = getConditionCandidates(checklist, {
      uuid: 'other',
      parent: GROUP,
    });
    expect(candidates.find((q) => q.uuid === 'type').description).toBe(
      'type (same row)',
    );
    expect(candidates.find((q) => q.uuid === 'top').description).toBe('top');
  });
});
