import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalMyTasksList } from 'waldur-js-client';

import { fetchMyTasks } from './queries';

const page = (data: unknown[]) =>
  ({
    data,
    response: { headers: new Headers({ 'x-result-count': `${data.length}` }) },
  }) as any;

describe('fetchMyTasks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalMyTasksList).mockResolvedValue(page([]));
  });

  it('asks for the open work alone by default, as the portal lists it', async () => {
    await fetchMyTasks();
    const { query } = vi.mocked(proposalMyTasksList).mock.calls[0][0];
    expect(query).not.toHaveProperty('include_upcoming');
  });

  it('asks for the steps coming up only when told to', async () => {
    await fetchMyTasks({ includeUpcoming: true });
    expect(vi.mocked(proposalMyTasksList).mock.calls[0][0].query).toMatchObject(
      { include_upcoming: true },
    );
  });
});
