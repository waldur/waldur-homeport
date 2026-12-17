import { describe, expect, it } from 'vitest';

import { selectFeedbackReportsFilter } from '@/table/generated/FeedbackReportsFilter';

import { getInboxFilter } from './inboxFilter';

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

  it('sends every chosen page and version', () => {
    expect(
      selectFeedbackReportsFilter({
        route_name: [
          { label: 'profile', value: 'profile' },
          { label: 'project.dashboard', value: 'project.dashboard' },
        ],
        backend_version: [
          { label: '8.1.9', value: '8.1.9' },
          { label: '8.1.10', value: '8.1.10' },
        ],
        frontend_version: [{ label: '8.1.10', value: '8.1.10' }],
      }),
    ).toEqual({
      route_name: ['profile', 'project.dashboard'],
      backend_version: ['8.1.9', '8.1.10'],
      frontend_version: ['8.1.10'],
    });
  });

  it('narrows the reports to the chosen author and assignee', () => {
    expect(
      selectFeedbackReportsFilter({
        user: { uuid: 'author-uuid' } as any,
        assignee: { uuid: 'assignee-uuid' } as any,
      }),
    ).toEqual({ user_uuid: 'author-uuid', assignee_uuid: 'assignee-uuid' });
  });

  it('reads a page saved as text before it took several values', () => {
    expect(getInboxFilter({ route_name: 'profile' })).toEqual({
      route_name: ['profile'],
    });
  });
});
