import { describe, expect, it } from 'vitest';

import {
  getOfferingChoiceError,
  isAggregateOffering,
  isOfferingChoiceEntry,
} from './aggregateOffering';

const cloud = {
  type: 'OpenStack.Tenant',
  parent_uuid: null,
  scope_uuid: 'settings',
  shared: true,
};
const aggregate = {
  type: 'OpenStack.Instance',
  parent_uuid: 'cloud',
  scope_uuid: null,
  shared: true,
};
const tenantOffering = {
  type: 'OpenStack.Instance',
  parent_uuid: 'cloud',
  scope_uuid: 'tenant',
  shared: false,
};

describe('isAggregateOffering', () => {
  it('is an offering with a parent and no scope', () => {
    expect(isAggregateOffering(aggregate)).toBe(true);
  });

  it('is not a tenant’s own offering, which has a scope', () => {
    expect(isAggregateOffering(tenantOffering)).toBe(false);
  });

  it('is only a VM or volume offering, as on the backend', () => {
    expect(
      isAggregateOffering({ ...aggregate, type: 'Marketplace.Slurm' }),
    ).toBe(false);
  });

  it('is not a top-level offering', () => {
    expect(isAggregateOffering(cloud)).toBe(false);
  });
});

describe('isOfferingChoiceEntry', () => {
  it('lets the form choose from a shared offering', () => {
    expect(isOfferingChoiceEntry(cloud)).toBe(true);
  });

  it('lets the form choose from an aggregate of a private cloud', () => {
    expect(isOfferingChoiceEntry({ ...aggregate, shared: false })).toBe(true);
  });

  it('keeps the tenant of a tenant’s own offering', () => {
    expect(isOfferingChoiceEntry(tenantOffering)).toBe(false);
  });
});

describe('getOfferingChoiceError', () => {
  it('refuses an order to the entry itself', () => {
    expect(getOfferingChoiceError(aggregate)).toBe(
      'Choose the private cloud to create this in.',
    );
  });

  it('accepts a tenant’s own offering and a shared offering', () => {
    expect(getOfferingChoiceError(tenantOffering)).toBeUndefined();
    expect(getOfferingChoiceError(cloud)).toBeUndefined();
  });
});
