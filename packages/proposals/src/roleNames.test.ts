import { afterEach, describe, expect, it } from 'vitest';

import {
  callManagerLabel,
  proposalManagerLabel,
  roleLabel,
  setRoleNameSource,
} from './roleNames';
import { getRemoveDisabledReason } from './team/teamRules';
import { responsibleRoleLabel } from './workflow/constants';

const nameRoles = (names: Record<string, string>) =>
  setRoleNameSource((role) => names[role]);

describe('roleLabel', () => {
  afterEach(() => setRoleNameSource(() => undefined));

  it('keeps the usual wording until the roles are known', () => {
    expect(callManagerLabel()).toBe('call manager');
  });

  it('keeps the usual wording for a role with its shipped name', () => {
    nameRoles({
      'CALL.MANAGER': 'Call manager',
      'CALL.REVIEWER': 'Call reviewer',
    });
    expect(callManagerLabel()).toBe('call manager');
    expect(responsibleRoleLabel('reviewer')).toBe('Reviewer');
  });

  it('never shows a machine name', () => {
    setRoleNameSource((role) => role);
    expect(proposalManagerLabel()).toBe('proposal manager');
  });

  it('names a renamed role as staff wrote it', () => {
    nameRoles({ 'PROPOSAL.MANAGER': 'Lead applicant' });
    expect(roleLabel('PROPOSAL.MANAGER', 'proposal manager')).toBe(
      'Lead applicant',
    );
    expect(getRemoveDisabledReason({ role_name: 'PROPOSAL.MANAGER' }, 1)).toBe(
      'A proposal must keep at least one Lead applicant. Grant the role to someone else first.',
    );
  });

  it('names the responsible roles of a step, but not the applicant', () => {
    nameRoles({
      'CALL.MANAGER': 'Programme officer',
      'CALL.REVIEWER': 'Expert',
      'CALL.PANEL_MEMBER': 'Committee member',
      'OFFERING.MANAGER': 'Service owner',
      'PROPOSAL.MANAGER': 'Lead applicant',
    });
    expect(responsibleRoleLabel('call_manager')).toBe('Programme officer');
    expect(responsibleRoleLabel('reviewer')).toBe('Expert');
    expect(responsibleRoleLabel('panel_member')).toBe('Committee member');
    expect(responsibleRoleLabel('offering_manager')).toBe('Service owner');
    expect(responsibleRoleLabel('applicant')).toBe('Applicant');
  });
});
