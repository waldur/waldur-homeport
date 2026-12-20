import { describe, expect, it } from 'vitest';

import { describeDueTasks } from './SummaryTab';

describe('describeDueTasks', () => {
  it('names a deadline once, however many reports of a step are due on it', () => {
    const task = (key: string) =>
      ({
        key,
        step_name: 'Individual reports',
        needed_label: 'Write your report',
        due_at: '2027-05-01T00:00:00Z',
      }) as any;
    expect(
      describeDueTasks([task('contribution:c-1'), task('contribution:c-2')]),
    ).toHaveLength(1);
  });
});
