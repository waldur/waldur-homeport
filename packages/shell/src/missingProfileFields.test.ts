import { describe, expect, it } from 'vitest';

import { sortMissingFields } from './missingProfileFields';

const user = { identityProviderFields: [], registrationMethod: 'eduteams' };

describe('sortMissingFields', () => {
  it('tells what the user can fill in from what they cannot', () => {
    expect(
      sortMissingFields({ ...user, identityProviderFields: ['gender'] }, [
        'first_name',
        'gender',
        'email',
        'civil_number',
      ]),
    ).toEqual({
      editable: ['first_name'],
      locked: ['gender'],
      email: true,
      readOnly: ['civil_number'],
    });
  });

  it('asks for the first and last name when the full name is missing', () => {
    expect(
      sortMissingFields(user, ['first_name', 'full_name']).editable,
    ).toEqual(['first_name', 'last_name']);
  });

  it('locks every field of a protected registration method', () => {
    const { locked, editable, email } = sortMissingFields(
      user,
      ['job_title', 'email'],
      ['eduteams'],
    );
    expect(locked).toEqual(['job_title', 'email']);
    expect(editable).toEqual([]);
    expect(email).toBe(false);
  });
});
