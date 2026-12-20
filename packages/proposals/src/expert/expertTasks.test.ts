import { describe, expect, it } from 'vitest';

import { groupByCall, isOtherTask, isReportTask } from './expertTasks';

const place = (callUuid: string, roundUuid?: string) => ({
  callUuid,
  callName: `Call ${callUuid}`,
  roundUuid,
  roundName: roundUuid ? `Cut-off ${roundUuid}` : undefined,
});

describe('groupByCall', () => {
  it('groups by call and cut-off, in the order each first appears', () => {
    const items = [
      { id: 1, ...place('a', 'r1') },
      { id: 2, ...place('b', 'r9') },
      { id: 3, ...place('a', 'r2') },
      { id: 4, ...place('a', 'r1') },
    ];
    const groups = groupByCall(items, (item) => item);
    expect(
      groups.map((group) => [
        group.callName,
        group.roundName,
        group.items.map((item) => item.id),
      ]),
    ).toEqual([
      ['Call a', 'Cut-off r1', [1, 4]],
      ['Call b', 'Cut-off r9', [2]],
      ['Call a', 'Cut-off r2', [3]],
    ]);
  });

  it('keeps an item without a cut-off apart from those of a round', () => {
    const groups = groupByCall(
      [
        { id: 1, ...place('a') },
        { id: 2, ...place('a', 'r1') },
        { id: 3, ...place('a') },
      ],
      (item) => item,
    );
    expect(groups.map((group) => group.roundName)).toEqual([
      null,
      'Cut-off r1',
    ]);
    expect(groups[0].items.map((item) => item.id)).toEqual([1, 3]);
  });

  it('gives distinct keys to every group', () => {
    const groups = groupByCall(
      [place('a'), place('a', 'r1'), place('b')],
      (item) => item,
    );
    expect(new Set(groups.map((group) => group.key)).size).toBe(3);
  });

  it('is empty for no items', () => {
    expect(groupByCall([], () => ({}))).toEqual([]);
  });
});

describe('the kinds of an expert task', () => {
  it('counts reports, reviews and completed steps as the expert’s reports', () => {
    expect(isReportTask({ needed: 'contribute' })).toBe(true);
    expect(isReportTask({ needed: 'review' })).toBe(true);
    expect(isReportTask({ needed: 'accept_delegation' })).toBe(true);
    expect(isReportTask({ needed: 'confirm_no_coi' })).toBe(false);
  });

  it('leaves to the portal what is neither a report nor a group of its own', () => {
    expect(isOtherTask({ needed: 'respond' })).toBe(true);
    expect(isOtherTask({ needed: 'answer_invitation' })).toBe(false);
  });

  it("leaves a team's task to the portal, where its team page opens it", () => {
    for (const view of ['call_team', 'offering_team'] as const) {
      expect(isReportTask({ needed: 'complete', view })).toBe(false);
      expect(isOtherTask({ needed: 'complete', view })).toBe(true);
    }
    expect(isReportTask({ needed: 'contribute', view: 'participant' })).toBe(
      true,
    );
    expect(isOtherTask({ needed: 'contribute' })).toBe(false);
  });
});
