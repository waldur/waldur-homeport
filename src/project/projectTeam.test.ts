import { describe, expect, it } from 'vitest';

import { countProjectMembers, exportProjectTeam } from './projectTeam';

const member = (uuid: string, name: string, role: string, email = '') => ({
  user_uuid: uuid,
  user_full_name: name,
  user_username: `${uuid}-login`,
  user_email: email,
  role_name: role,
  role_uuid: role,
});

describe('countProjectMembers', () => {
  it('counts each person once, whatever their roles', () => {
    expect(
      countProjectMembers([
        member('u1', 'Mari', 'ADMIN'),
        member('u1', 'Mari', 'MANAGER'),
        member('u2', 'Jaan', 'MEMBER'),
      ]),
    ).toBe(2);
  });

  it('counts an empty team as 0 and a hidden one as null', () => {
    expect(countProjectMembers([])).toBe(0);
    expect(countProjectMembers(null)).toBeNull();
  });
});

describe('exportProjectTeam', () => {
  it('writes everyone with their email and roles', () => {
    expect(
      exportProjectTeam([
        member('u1', 'Mari', 'ADMIN', 'mari@example.com'),
        member('u1', 'Mari', 'MANAGER', 'mari@example.com'),
        member('u2', '', 'M'),
      ]),
    ).toBe('Mari <mari@example.com> (ADMIN, MANAGER); u2-login (M)');
  });

  it('writes nothing for a team the viewer may not see', () => {
    expect(exportProjectTeam(null)).toBe('');
  });
});
