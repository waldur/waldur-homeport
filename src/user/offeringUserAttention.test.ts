import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceOfferingUsersList } from 'waldur-js-client';

import {
  fetchAttentionRequiredOfferingUsers,
  hasServiceProviderComment,
  liveAccountRequiresAttention,
  mergeOfferingUsersByUuid,
} from './offeringUserAttention';

vi.mock('@/core/api', () => ({
  // One page is enough here; paging itself is getAllPages' concern.
  getAllPages: vi.fn(async (fetchPage) => (await fetchPage(1)).data ?? []),
}));

describe('mergeOfferingUsersByUuid', () => {
  it('deduplicates offering users by uuid', () => {
    const users = [
      { uuid: '1', state: 'OK', runtime_state: 'Active' },
      { uuid: '1', state: 'OK', runtime_state: 'Pending account linking' },
      { uuid: '2', state: 'Pending account linking' },
    ];

    expect(mergeOfferingUsersByUuid(users)).toEqual([
      { uuid: '1', state: 'OK', runtime_state: 'Pending account linking' },
      { uuid: '2', state: 'Pending account linking' },
    ]);
  });
});

describe('hasServiceProviderComment', () => {
  it('ignores empty and whitespace-only comments', () => {
    expect(hasServiceProviderComment({ service_provider_comment: '' })).toBe(
      false,
    );
    expect(hasServiceProviderComment({ service_provider_comment: '  ' })).toBe(
      false,
    );
    expect(hasServiceProviderComment({})).toBe(false);
    expect(
      hasServiceProviderComment({ service_provider_comment: 'Link account' }),
    ).toBe(true);
  });
});

describe('liveAccountRequiresAttention', () => {
  it('flags pending accounts and accounts with a provider message', () => {
    expect(
      liveAccountRequiresAttention({ state: 'Pending account linking' }),
    ).toBe(true);
    expect(
      liveAccountRequiresAttention({
        state: 'OK',
        service_provider_comment: 'Your quota changes on Monday',
      }),
    ).toBe(true);
    expect(
      liveAccountRequiresAttention({
        state: 'OK',
        service_provider_comment: '',
      }),
    ).toBe(false);
  });
});

describe('fetchAttentionRequiredOfferingUsers', () => {
  beforeEach(() => {
    vi.mocked(marketplaceOfferingUsersList).mockReset();
  });

  it('returns accounts with a provider message alongside pending ones', async () => {
    vi.mocked(marketplaceOfferingUsersList).mockImplementation((({ query }) => {
      if (query.runtime_state) {
        return Promise.resolve({
          data: [{ uuid: 'runtime', state: 'OK' }],
        });
      }
      return Promise.resolve({
        data: [
          { uuid: 'pending', state: 'Pending account linking' },
          {
            uuid: 'commented',
            state: 'OK',
            service_provider_comment: 'Please link your account',
          },
          { uuid: 'quiet', state: 'OK', service_provider_comment: '' },
        ],
      });
    }) as any);

    const users = await fetchAttentionRequiredOfferingUsers({
      userUuid: 'user',
      field: ['uuid', 'offering_name'],
    });

    expect(users.map((user) => user.uuid).sort()).toEqual([
      'commented',
      'pending',
      'runtime',
    ]);
  });

  it('asks only for live accounts and for the fields the rules read', async () => {
    vi.mocked(marketplaceOfferingUsersList).mockResolvedValue({
      data: [],
    } as any);

    await fetchAttentionRequiredOfferingUsers({
      userUuid: 'user',
      field: ['uuid', 'offering_name'],
    });

    const liveQuery = vi
      .mocked(marketplaceOfferingUsersList)
      .mock.calls.map(([options]) => options.query)
      .find((query) => query.state);

    expect(liveQuery.state).not.toContain('Deleted');
    expect(liveQuery.state).not.toContain('Requested deletion');
    expect(liveQuery.field).toEqual(
      expect.arrayContaining([
        'uuid',
        'offering_name',
        'state',
        'service_provider_comment',
      ]),
    );
  });
});
