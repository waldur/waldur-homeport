import { describe, expect, it } from 'vitest';
import type { MyTask } from 'waldur-js-client';

import { isWrittenHere, reportTaskUrl } from './links';

const task = (extra: Partial<MyTask>) => extra as MyTask;

describe('reportTaskUrl', () => {
  it('opens the review form of a review task', () => {
    expect(
      reportTaskUrl(task({ target: 'review', target_uuid: 'abc123' })),
    ).toMatch(/\/proposal-review\/abc123\/$/);
  });

  it('opens the proposal at the task section', () => {
    expect(
      reportTaskUrl(
        task({
          target: 'proposal',
          proposal_uuid: 'p1',
          target_section: 'final-report',
        }),
      ),
    ).toMatch(/\/proposals\/p1\/#final-report$/);
  });

  it('keeps a value from the API inside its own path segment', () => {
    const url = reportTaskUrl(
      task({ target: 'round_report', target_uuid: '../../logout' }),
    );
    expect(url).toMatch(/\/round-reports\/..%2F..%2Flogout\/$/);
    expect(url).not.toContain('/logout');
  });

  it('opens nowhere for a task without a target', () => {
    expect(reportTaskUrl(task({ target: 'review' }))).toBeNull();
  });
});

describe('isWrittenHere', () => {
  const contribute = task({
    needed: 'contribute',
    target: 'proposal',
    proposal_uuid: 'p1',
  });

  it('writes a contribution to a proposal in its panel', () => {
    expect(isWrittenHere(contribute)).toBe(true);
    expect(isWrittenHere({ ...contribute, needed: 'accept_delegation' })).toBe(
      true,
    );
  });

  it("leaves an offering's assessment, a review and a step to complete to the portal", () => {
    expect(isWrittenHere({ ...contribute, offering_uuid: 'o1' })).toBe(false);
    expect(isWrittenHere({ ...contribute, needed: 'review' })).toBe(false);
    expect(isWrittenHere({ ...contribute, needed: 'complete' })).toBe(false);
  });
});
