import { describe, expect, it } from 'vitest';

import { getImportedRows } from './getImportedRows';

const owner = { uuid: 'r1', name: 'CUSTOMER.OWNER', description: 'Owner' };
const member = { uuid: 'r2', name: 'PROJECT.MEMBER', description: 'Member' };
const alpha = { uuid: 'P1', name: 'Alpha' };
const beta = { uuid: 'P2', name: 'Beta' };
const context = {
  roles: [owner, member],
  defaultRole: owner,
  defaultProject: alpha,
  projects: [alpha, beta],
};
const importOne = (item, options = {}) =>
  getImportedRows([{ email: 'a@example.com', ...item }], {
    ...context,
    ...options,
  })[0].role_project;

describe('getImportedRows', () => {
  it('finds a role by name or description, whatever the case', () => {
    expect(importOne({ role: 'project.member' }).role).toBe(member);
    expect(importOne({ role: 'MEMBER' }).role).toBe(member);
  });

  it('finds a project by name or id', () => {
    expect(importOne({ role: 'Member', project: 'beta' }).project).toBe(beta);
    expect(importOne({ role: 'Member', project: 'p2' }).project).toBe(beta);
  });

  it('takes the defaults for what the file has no column for', () => {
    expect(importOne({})).toEqual({ role: owner, project: alpha });
  });

  it('keeps to the default project where there is no choice of one', () => {
    expect(
      importOne({ role: 'Member', project: 'beta' }, { projects: undefined })
        .project,
    ).toBe(alpha);
  });

  it('leaves an unknown or an empty role to be picked', () => {
    expect(importOne({ role: 'nobody' }).role).toBeUndefined();
    expect(importOne({ role: '' })).toBeNull();
  });
});
