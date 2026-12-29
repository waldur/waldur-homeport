import { describe, expect, it } from 'vitest';

import {
  filterOfferingComponents,
  getFormLimitParser,
  getFormLimitSerializer,
} from './limitUnits';

const TENANT = 'OpenStack.Tenant';
const VM = 'VMware.VirtualMachine';

describe('limit units', () => {
  it('shows tenant memory and storage in GB and stores them in MB', () => {
    const stored = { cores: 4, ram: 8192, storage: 102400 };
    const shown = { cores: 4, ram: 8, storage: 100 };
    expect(getFormLimitParser(TENANT)(stored)).toEqual(shown);
    expect(getFormLimitSerializer(TENANT)(shown)).toEqual(stored);
  });

  it('keeps volume type limits of a tenant as they are', () => {
    const limits = { cores: 1, ram: 1024, storage: 1024, gigabytes_ssd: 10 };
    expect(getFormLimitParser(TENANT)(limits).gigabytes_ssd).toBe(10);
    expect(getFormLimitSerializer(TENANT)(limits).gigabytes_ssd).toBe(10);
  });

  it('shows VMware memory and disk in GB and stores them in MB', () => {
    const stored = { cpu: 2, ram: 4096, disk: 20480 };
    const shown = { cpu: 2, ram: 4, disk: 20 };
    expect(getFormLimitParser(VM)(stored)).toEqual(shown);
    expect(getFormLimitSerializer(VM)(shown)).toEqual(stored);
  });

  it('leaves the limits of any other offering alone', () => {
    const limits = { ram: 2048 };
    for (const type of ['SlurmInvoices.SlurmPackage', 'toString', '']) {
      expect(getFormLimitParser(type)(limits)).toBe(limits);
      expect(getFormLimitSerializer(type)(limits)).toBe(limits);
    }
  });

  it('passes missing limits through', () => {
    for (const type of [TENANT, VM, 'Marketplace.Basic']) {
      expect(getFormLimitParser(type)(undefined)).toBeUndefined();
      expect(getFormLimitSerializer(type)(undefined)).toBeUndefined();
    }
  });
});

describe('filterOfferingComponents', () => {
  const components = [
    { type: 'cores', is_builtin: true },
    { type: 'ram', is_builtin: true },
    { type: 'storage', is_builtin: true },
    { type: 'gigabytes_ssd', is_builtin: true },
    { type: 'support', is_builtin: false },
  ] as any[];
  const typesOf = (offering) =>
    filterOfferingComponents(offering).map((component) => component.type);

  it('hides volume types of a tenant with one storage quota', () => {
    const expected = ['cores', 'ram', 'storage', 'support'];
    expect(typesOf({ type: TENANT, components })).toEqual(expected);
    expect(
      typesOf({
        type: TENANT,
        components,
        plugin_options: { storage_mode: 'fixed' },
      }),
    ).toEqual(expected);
  });

  it('hides the storage quota of a tenant with a quota per volume type', () => {
    expect(
      typesOf({
        type: TENANT,
        components,
        plugin_options: { storage_mode: 'dynamic' },
      }),
    ).toEqual(['cores', 'ram', 'gigabytes_ssd', 'support']);
  });

  it('shows every component of any other offering', () => {
    expect(
      filterOfferingComponents({ type: 'Marketplace.Basic', components }),
    ).toBe(components);
  });
});
