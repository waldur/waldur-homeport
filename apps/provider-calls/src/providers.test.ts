import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceServiceProvidersList,
  MePermission,
  proposalRequestedOfferingsCount,
} from 'waldur-js-client';

import { ACCEPT_CALL_REQUEST, Grants } from './permissions';
import { collectProviders, getProviderRoles, readsOnly } from './providers';

const grant = (fields: Partial<MePermission>): MePermission =>
  ({
    role_name: 'MANAGER',
    scope_type: 'offering',
    scope_uuid: 'offering-1',
    scope_name: 'Cluster',
    customer_uuid: 'north',
    customer_name: 'Northern Centre',
    expiration_time: null,
    ...fields,
  }) as MePermission;

const grantsOf = (permissions: MePermission[], extra?: Partial<Grants>) =>
  ({
    isStaff: false,
    permissions,
    roles: new Map([
      ['MANAGER', new Set([ACCEPT_CALL_REQUEST])],
      ['OWNER', new Set([ACCEPT_CALL_REQUEST])],
      ['EVALUATOR', new Set(['OFFERING.VIEW'])],
    ]),
    ...extra,
  }) satisfies Grants;

const owner = (uuid: string, name: string) =>
  grant({
    role_name: 'OWNER',
    scope_type: 'customer',
    scope_uuid: uuid,
    scope_name: name,
    customer_uuid: uuid,
  });

const counted = (count: number) =>
  ({
    data: undefined,
    response: { headers: new Headers({ 'x-result-count': String(count) }) },
  }) as never;

describe('getProviderRoles', () => {
  it('takes an offering role that answers call requests as the team', () => {
    const { team, organisations } = getProviderRoles(grantsOf([grant({})]));
    expect(team).toEqual([
      { uuid: 'north', name: 'Northern Centre', isTeam: true },
    ]);
    expect(organisations).toEqual([]);
  });

  it('ignores an offering role that cannot answer, such as an evaluator', () => {
    const { team } = getProviderRoles(
      grantsOf([grant({ role_name: 'EVALUATOR' })]),
    );
    expect(team).toEqual([]);
  });

  it('goes by what a role carries, not by its name', () => {
    const grants = grantsOf([grant({ role_name: 'CUSTOM' })]);
    grants.roles.set('CUSTOM', new Set([ACCEPT_CALL_REQUEST]));
    expect(getProviderRoles(grants).team).toHaveLength(1);
  });

  it('leaves out an expired role', () => {
    const { team } = getProviderRoles(
      grantsOf([grant({ expiration_time: '2000-01-01T00:00:00Z' })]),
    );
    expect(team).toEqual([]);
  });

  it('offers an organisation role as a candidate, unless already the team', () => {
    const owner = grant({
      role_name: 'OWNER',
      scope_type: 'customer',
      scope_uuid: 'south',
      scope_name: 'Southern Centre',
      customer_uuid: 'south',
    });
    expect(getProviderRoles(grantsOf([owner])).organisations).toEqual([
      { uuid: 'south', name: 'Southern Centre' },
    ]);
    const both = grantsOf([
      grant({}),
      grant({
        role_name: 'OWNER',
        scope_type: 'customer',
        scope_uuid: 'north',
      }),
    ]);
    expect(getProviderRoles(both).organisations).toEqual([]);
  });
});

describe('collectProviders', () => {
  beforeEach(() => {
    vi.mocked(proposalRequestedOfferingsCount).mockReset();
    vi.mocked(marketplaceServiceProvidersList).mockReset();
  });

  it('keeps an owned organisation only when a call requested its offerings', async () => {
    vi.mocked(proposalRequestedOfferingsCount).mockImplementation(({ query }) =>
      Promise.resolve(counted(query.provider_uuid === 'south' ? 2 : 0)),
    );
    const providers = await collectProviders(
      grantsOf([
        grant({}),
        owner('south', 'Southern Centre'),
        owner('shop', 'A Consumer'),
      ]),
    );
    expect(providers).toEqual([
      { uuid: 'north', name: 'Northern Centre', isTeam: true },
      { uuid: 'south', name: 'Southern Centre', isTeam: false },
    ]);
    expect(marketplaceServiceProvidersList).not.toHaveBeenCalled();
  });

  it.each([
    ['staff', { isStaff: true }],
    ['support', { isSupport: true }],
  ])('gives %s every service provider, by name', async (_, extra) => {
    vi.mocked(marketplaceServiceProvidersList).mockResolvedValue({
      data: [
        { customer_uuid: 'south', customer_name: 'Southern Centre' },
        { customer_uuid: 'north', customer_name: 'Northern Centre' },
      ],
      response: { headers: new Headers({ 'x-result-count': '2' }) },
    } as never);
    const providers = await collectProviders(grantsOf([], extra));
    expect(providers.map((provider) => provider.name)).toEqual([
      'Northern Centre',
      'Southern Centre',
    ]);
    expect(providers.every((provider) => !provider.isTeam)).toBe(true);
    expect(proposalRequestedOfferingsCount).not.toHaveBeenCalled();
  });

  it('marks the team of a staff user who is also an offering manager', async () => {
    vi.mocked(marketplaceServiceProvidersList).mockResolvedValue({
      data: [
        { customer_uuid: 'south', customer_name: 'Southern Centre' },
        { customer_uuid: 'north', customer_name: 'Northern Centre' },
      ],
      response: { headers: new Headers({ 'x-result-count': '2' }) },
    } as never);
    const providers = await collectProviders(
      grantsOf([grant({})], { isStaff: true }),
    );
    expect(providers).toEqual([
      { uuid: 'north', name: 'Northern Centre', isTeam: true },
      { uuid: 'south', name: 'Southern Centre', isTeam: false },
    ]);
  });

  it('keeps the rest of the list when one organisation cannot be counted', async () => {
    vi.mocked(proposalRequestedOfferingsCount).mockImplementation(
      ({ query }: any) =>
        query.provider_uuid === 'south'
          ? Promise.reject(new Error('offline'))
          : Promise.resolve(counted(1)),
    );
    const providers = await collectProviders(
      grantsOf([grant({}), owner('south', 'Southern Centre')]),
    );
    expect(providers).toEqual([
      { uuid: 'north', name: 'Northern Centre', isTeam: true },
    ]);
  });

  it('gives a site-wide role that answers call invitations every provider, its teams marked', async () => {
    vi.mocked(marketplaceServiceProvidersList).mockResolvedValue({
      data: [
        { customer_uuid: 'south', customer_name: 'Southern Centre' },
        { customer_uuid: 'north', customer_name: 'Northern Centre' },
      ],
      response: { headers: new Headers({ 'x-result-count': '2' }) },
    } as never);
    const siteWide = grant({
      role_name: 'OWNER',
      scope_type: 'global',
      scope_uuid: 'site',
      customer_uuid: undefined,
    });
    const providers = await collectProviders(grantsOf([siteWide, grant({})]));
    expect(providers).toEqual([
      { uuid: 'north', name: 'Northern Centre', isTeam: true },
      { uuid: 'south', name: 'Southern Centre', isTeam: false },
    ]);
  });

  it('does not open every provider to a site-wide role that cannot answer', async () => {
    const siteWide = grant({
      role_name: 'EVALUATOR',
      scope_type: 'global',
      scope_uuid: 'site',
      customer_uuid: undefined,
    });
    const providers = await collectProviders(grantsOf([siteWide, grant({})]));
    expect(providers).toEqual([
      { uuid: 'north', name: 'Northern Centre', isTeam: true },
    ]);
    expect(marketplaceServiceProvidersList).not.toHaveBeenCalled();
  });
});

describe('readsOnly', () => {
  const south = { uuid: 'south', name: 'Southern Centre', isTeam: false };

  it('marks support looking into a provider they have no role at', () => {
    expect(readsOnly(grantsOf([], { isSupport: true }), south)).toBe(true);
  });

  it('lets support act where they answer invitations themselves', () => {
    expect(
      readsOnly(
        grantsOf([owner('south', 'Southern Centre')], { isSupport: true }),
        south,
      ),
    ).toBe(false);
    expect(
      readsOnly(grantsOf([], { isSupport: true }), { ...south, isTeam: true }),
    ).toBe(false);
  });

  it('never marks staff or anyone without support', () => {
    expect(
      readsOnly(grantsOf([], { isStaff: true, isSupport: true }), south),
    ).toBe(false);
    expect(readsOnly(grantsOf([]), south)).toBe(false);
  });
});
