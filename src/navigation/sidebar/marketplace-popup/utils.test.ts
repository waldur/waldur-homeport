import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceCategoriesList,
  marketplaceProviderOfferingsList,
  marketplacePublicOfferingsList,
} from 'waldur-js-client';

import { mockListResponse } from '@/test/utils';

import { fetchCategories, fetchOfferingsByPage } from './utils';

const customer = { uuid: 'customer-uuid' } as any;
const project = { uuid: 'project-uuid' } as any;
const category = { uuid: 'category-uuid' } as any;

describe('fetchOfferingsByPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports the TOTAL result count, not just the length of the page', async () => {
    // One page of 20 offerings, but 44 exist in total. If itemCount were the
    // page length, InfiniteLoader would never request pages 2+ and the popup
    // would cap the list at 20 (the bug this guards against).
    const page = Array.from({ length: 20 }, (_, i) => ({
      uuid: `offering-${i}`,
    }));
    vi.mocked(marketplacePublicOfferingsList).mockResolvedValue(
      mockListResponse(page, 44),
    );

    const result = await fetchOfferingsByPage(
      customer,
      project,
      category,
      '',
      1,
      20,
    );

    expect(result.pageElements).toHaveLength(20);
    expect(result.itemCount).toBe(44);
  });

  it('falls back to the page length when the count header is missing', async () => {
    const page = Array.from({ length: 7 }, (_, i) => ({
      uuid: `offering-${i}`,
    }));
    const response = mockListResponse(page);
    response.response.headers.delete('x-result-count');
    vi.mocked(marketplacePublicOfferingsList).mockResolvedValue(response);

    const result = await fetchOfferingsByPage(
      customer,
      project,
      category,
      '',
      1,
      20,
    );

    expect(result.itemCount).toBe(7);
  });

  it.each([
    ['lists the tenants of a selected project', project, false],
    ['lists one entry per cloud without a project', undefined, true],
  ])('%s', async (_, selectedProject, collapse) => {
    vi.mocked(marketplacePublicOfferingsList).mockResolvedValue(
      mockListResponse([]),
    );
    await fetchOfferingsByPage(customer, selectedProject, category, '', 1, 20);
    expect(
      vi.mocked(marketplacePublicOfferingsList).mock.calls[0][0].query
        .collapse_child_offerings,
    ).toBe(collapse);
  });

  it('keeps the import list on the provider endpoint', async () => {
    vi.mocked(marketplaceProviderOfferingsList).mockResolvedValue(
      mockListResponse([]),
    );
    await fetchOfferingsByPage(customer, project, category, '', 1, 20, true);
    expect(marketplaceProviderOfferingsList).toHaveBeenCalled();
    expect(marketplacePublicOfferingsList).not.toHaveBeenCalled();
  });
});

describe('fetchCategories', () => {
  const mockCounts = (tenants: number, clouds: number) =>
    vi.mocked(marketplaceCategoriesList).mockImplementation((({ query }) =>
      Promise.resolve(
        mockListResponse([
          {
            uuid: 'vm',
            offering_count: query.collapse_child_offerings ? clouds : tenants,
          },
        ]),
      )) as any);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("counts the project's own tenants", async () => {
    mockCounts(4, 5);
    expect(await fetchCategories(customer, project)).toEqual([
      { uuid: 'vm', offering_count: 4 },
    ]);
  });

  it('marks a category in which the project has no tenant yet', async () => {
    mockCounts(0, 5);
    expect(await fetchCategories(customer, project)).toEqual([
      { uuid: 'vm', offering_count: 0, needs_private_cloud: true },
    ]);
  });

  it('does not mark a category without any offering', async () => {
    mockCounts(0, 0);
    expect(await fetchCategories(customer, project)).toEqual([
      { uuid: 'vm', offering_count: 0 },
    ]);
  });

  it.each([
    ['without a project', undefined, false],
    ['for the import dialog', project, true],
  ])('counts one entry per cloud %s', async (_, selected, importable) => {
    mockCounts(0, 5);
    expect(await fetchCategories(customer, selected, '', importable)).toEqual([
      { uuid: 'vm', offering_count: 5 },
    ]);
    expect(marketplaceCategoriesList).toHaveBeenCalledTimes(1);
  });
});
