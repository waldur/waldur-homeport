import { describe, expect, it } from 'vitest';

import { selectFeedbackReportsFilter } from '@/table/generated/FeedbackReportsFilter';

describe('feedback inbox filter', () => {
  it('narrows the reports to the chosen micro-app', () => {
    expect(
      selectFeedbackReportsFilter({
        micro_app: { label: 'AI inference', value: 'ai-inference' },
      }),
    ).toEqual({ micro_app: 'ai-inference' });
  });

  it('leaves the micro-app out when none is chosen', () => {
    expect(selectFeedbackReportsFilter({})).not.toHaveProperty('micro_app');
  });
});
