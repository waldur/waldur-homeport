import { describe, expect, it } from 'vitest';

import { organizationHref, parsePath, storageHref } from './router';

describe('parsePath', () => {
  it('reads the project and section', () => {
    expect(parsePath('projects/p1/usage/')).toEqual({
      projectUuid: 'p1',
      section: 'usage',
    });
    expect(parsePath('projects/p1/')).toEqual({
      projectUuid: 'p1',
      section: 'overview',
    });
  });

  it('reads one VM, a requested VM and the new-VM form under vms/', () => {
    expect(parsePath('projects/p1/vms/vm1/')).toEqual({
      projectUuid: 'p1',
      section: 'vms',
      vmUuid: 'vm1',
    });
    expect(parsePath('projects/p1/vms/vm1/disks/')).toEqual({
      projectUuid: 'p1',
      section: 'vms',
      vmUuid: 'vm1',
      vmTab: 'disks',
    });
    expect(parsePath('projects/p1/vms/new/')).toEqual({
      projectUuid: 'p1',
      section: 'vms',
      creating: true,
    });
    expect(parsePath('projects/p1/vms/requested/r1/')).toEqual({
      projectUuid: 'p1',
      section: 'vms',
      requestedUuid: 'r1',
    });
  });

  it('reads an organization’s overview', () => {
    expect(parsePath('organizations/c1/')).toEqual({
      section: 'overview',
      customerUuid: 'c1',
    });
    expect(parsePath(organizationHref('c1').replace(/^\//, ''))).toEqual({
      section: 'overview',
      customerUuid: 'c1',
    });
  });

  it('reads object storage and one storage resource', () => {
    expect(parsePath('projects/p1/storage/')).toEqual({
      projectUuid: 'p1',
      section: 'storage',
    });
    expect(parsePath('projects/p1/storage/r1/')).toEqual({
      projectUuid: 'p1',
      section: 'storage',
      storageUuid: 'r1',
    });
    expect(parsePath(storageHref('p1', 'r1').replace(/^\//, ''))).toEqual({
      projectUuid: 'p1',
      section: 'storage',
      storageUuid: 'r1',
    });
  });

  it('falls back to the overview for anything else', () => {
    expect(parsePath('')).toEqual({ section: 'overview' });
    expect(parsePath('elsewhere/x/')).toEqual({ section: 'overview' });
    expect(parsePath('projects/p1/unknown/x/')).toEqual({
      projectUuid: 'p1',
      section: 'overview',
    });
  });
});
