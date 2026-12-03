import { describe, expect, it } from 'vitest';
import { InvoiceItemDetail, Resource } from 'waldur-js-client';

import { groupByResource, typeLabel } from './UsagePage';

const item = (fields: Partial<InvoiceItemDetail>): InvoiceItemDetail =>
  ({
    uuid: 'item',
    name: 'CPU',
    price: 0,
    offering_name: null,
    ...fields,
  }) as InvoiceItemDetail;

const resources = new Map<string, Resource>([
  [
    'http://api/resources/vm-1/',
    {
      url: 'http://api/resources/vm-1/',
      name: 'app-vm-01',
      offering_type: 'OpenStack.Instance',
    } as Resource,
  ],
  [
    'http://api/resources/tenant-1/',
    {
      url: 'http://api/resources/tenant-1/',
      name: 'web-tenant',
      offering_type: 'OpenStack.Tenant',
    } as Resource,
  ],
]);

describe('groupByResource', () => {
  it('sums the items of one resource and names it from the resource', () => {
    const rows = groupByResource(
      [
        item({
          uuid: 'a',
          resource: 'http://api/resources/vm-1/',
          name: 'app-vm-01 / Small / CPU',
          quantity: '720',
          measured_unit: 'hours',
          price: 10,
        }),
        item({
          uuid: 'b',
          resource: 'http://api/resources/vm-1/',
          name: 'RAM',
          price: 5.5,
        }),
      ],
      resources,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: 'app-vm-01',
      type: 'Virtual machines',
      cost: 15.5,
      lines: ['CPU · 720 hours', 'RAM'],
    });
  });

  it('sorts resources by cost, most expensive first', () => {
    const rows = groupByResource(
      [
        item({ uuid: 'a', resource: 'http://api/resources/vm-1/', price: 3 }),
        item({
          uuid: 'b',
          resource: 'http://api/resources/tenant-1/',
          price: 30,
        }),
      ],
      resources,
    );
    expect(rows.map((row) => row.name)).toEqual(['web-tenant', 'app-vm-01']);
  });

  it('keeps an item of a resource it does not know, under its own name', () => {
    const rows = groupByResource(
      [
        item({
          uuid: 'c',
          resource: 'http://api/resources/gone/',
          name: 'Support fee',
          offering_name: 'Premium support',
          price: '12.00' as unknown as number,
        }),
        item({ uuid: 'd', resource: null, name: 'Compensation', price: -2 }),
      ],
      resources,
    );
    expect(rows).toEqual([
      expect.objectContaining({
        name: 'Support fee',
        type: 'Premium support',
        cost: 12,
      }),
      expect.objectContaining({
        name: 'Compensation',
        type: 'Other',
        cost: -2,
      }),
    ]);
  });
});

describe('typeLabel', () => {
  it('names the platform types in the app’s words', () => {
    expect(typeLabel('OpenStack.Tenant')).toBe('Compute quota');
    expect(typeLabel('Rancher.Cluster')).toBe('Kubernetes');
    expect(typeLabel('Marketplace.Slurm', 'HPC')).toBe('HPC');
  });
});
