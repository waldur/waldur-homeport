import { describe, expect, it } from 'vitest';
import { OpenStackInstance, Resource } from 'waldur-js-client';

import { buildRows, countGroups, filterRows, groupOf } from './vmList';

const vm = (fields: Partial<OpenStackInstance>) =>
  ({
    uuid: fields.name,
    state: 'OK',
    runtime_state: 'ACTIVE',
    error_message: '',
    tenant_uuid: 't1',
    external_ips: [],
    internal_ips: [],
    ...fields,
  }) as OpenStackInstance;

const vms = [
  vm({ name: 'web-02', external_ips: ['203.0.113.22'] }),
  vm({
    name: 'db-01',
    internal_ips: ['192.168.1.5'],
    image_name: 'Rocky Linux 9',
  }),
  vm({ name: 'batch-01', runtime_state: 'SHUTOFF' }),
  vm({ name: 'broken', state: 'ERRED', error_message: 'No valid host' }),
  vm({ name: 'busy', state: 'UPDATE_SCHEDULED', action: 'Stop' }),
];
const requests = [
  { uuid: 'r1', name: 'web-03', parent_name: 'Web' } as Resource,
];
const rows = buildRows(vms, requests, new Map([['t1', 'Web']]));

describe('VM list rows', () => {
  it('puts requests first, then VMs by name, each in its status group', () => {
    expect(rows.map((row) => [row.name, row.group])).toEqual([
      ['web-03', 'requested'],
      ['batch-01', 'stopped'],
      ['broken', 'error'],
      ['busy', 'changing'],
      ['db-01', 'running'],
      ['web-02', 'running'],
    ]);
  });

  it('counts each group for the filter', () => {
    expect(countGroups(rows)).toEqual({
      running: 2,
      stopped: 1,
      changing: 1,
      error: 1,
      requested: 1,
    });
  });

  it('searches names, addresses, operating systems and quotas', () => {
    expect(filterRows(rows, '203.0.113', 'all').map((row) => row.name)).toEqual(
      ['web-02'],
    );
    expect(filterRows(rows, 'rocky', 'all').map((row) => row.name)).toEqual([
      'db-01',
    ]);
    expect(filterRows(rows, 'web', 'running').map((row) => row.name)).toEqual([
      'db-01',
      'web-02',
    ]);
  });

  it('files an erred VM under error, whatever its runtime state', () => {
    expect(groupOf(vm({ state: 'ERRED', runtime_state: 'ACTIVE' }))).toBe(
      'error',
    );
  });
});
