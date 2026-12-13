import { beforeEach, describe, expect, it, vi } from 'vitest';

import { loadRoleScopeOptions, formatRoleScopeOption } from './roleScopeLoader';

const loaders = vi.hoisted(() => ({
  call: vi.fn(),
  customer: vi.fn(),
  project: vi.fn(),
  proposal: vi.fn(),
  offering: vi.fn(),
}));

vi.mock('@/user/affiliations/grantScopeLoaders', () => ({
  grantScopeLoaders: loaders,
}));

const page = (names: string[], hasMore = false) => ({
  options: names.map((name) => ({ uuid: `u-${name}`, name })),
  hasMore,
});

beforeEach(() => {
  Object.values(loaders).forEach((loader) => loader.mockReset());
});

describe('loadRoleScopeOptions', () => {
  it('searches calls, organizations, projects, proposals and offerings', async () => {
    loaders.call.mockResolvedValue(page(['Physics']));
    loaders.customer.mockResolvedValue(page(['Acme']));
    loaders.project.mockResolvedValue(page(['Beeline']));
    loaders.proposal.mockResolvedValue(page(['Dark matter']));
    loaders.offering.mockResolvedValue(page(['HPC']));

    const result = await loadRoleScopeOptions('a', [], { page: 1 });

    Object.values(loaders).forEach((loader) =>
      expect(loader).toHaveBeenCalledWith('a', [], { page: 1 }),
    );
    expect(result.options).toEqual([
      { uuid: 'u-Physics', name: 'Physics', scope_type: 'call' },
      { uuid: 'u-Acme', name: 'Acme', scope_type: 'customer' },
      { uuid: 'u-Beeline', name: 'Beeline', scope_type: 'project' },
      { uuid: 'u-Dark matter', name: 'Dark matter', scope_type: 'proposal' },
      { uuid: 'u-HPC', name: 'HPC', scope_type: 'offering' },
    ]);
    expect(result.hasMore).toBe(false);
  });

  it('asks only the types that have more on the next page', async () => {
    loaders.call.mockResolvedValue(page(['Physics'], true));
    loaders.customer.mockResolvedValue(page(['Acme']));
    loaders.project.mockResolvedValue(page([]));
    loaders.proposal.mockResolvedValue(page(['P1'], true));
    loaders.offering.mockResolvedValue(page([]));

    const first = await loadRoleScopeOptions('', [], undefined);
    expect(first.hasMore).toBe(true);
    expect(first.additional).toEqual({ page: 2, types: ['call', 'proposal'] });

    loaders.call.mockResolvedValue(page(['Chemistry']));
    loaders.proposal.mockResolvedValue(page(['P2']));
    const second = await loadRoleScopeOptions(
      '',
      first.options,
      first.additional,
    );

    expect(loaders.customer).toHaveBeenCalledTimes(1);
    // Each type is paged against its own options only.
    expect(loaders.call).toHaveBeenLastCalledWith(
      '',
      [{ uuid: 'u-Physics', name: 'Physics', scope_type: 'call' }],
      { page: 2 },
    );
    expect(second.options.map((option) => option.name)).toEqual([
      'Chemistry',
      'P2',
    ]);
    expect(second.hasMore).toBe(false);
  });
});

describe('formatRoleScopeOption', () => {
  it('names the scope type', () => {
    expect(
      formatRoleScopeOption({ uuid: 'x', name: 'HPC', scope_type: 'offering' }),
    ).toBe('Offering: HPC');
  });
});
