import { describe, expect, it } from 'vitest';

import { describeRole } from './roleLabel';

describe('describeRole', () => {
  it('marks the lead of a role', () => {
    expect(describeRole({ role_name: 'Rapporteur', is_lead: true })).toBe(
      'Rapporteur (lead)',
    );
  });

  it('names any other holder by the role alone', () => {
    expect(describeRole({ role_name: 'Rapporteur', is_lead: false })).toBe(
      'Rapporteur',
    );
    expect(describeRole({ role_name: 'Rapporteur', is_lead: null })).toBe(
      'Rapporteur',
    );
  });

  it('does not mark twice a role whose name already says lead', () => {
    expect(describeRole({ role_name: 'Lead rapporteur', is_lead: true })).toBe(
      'Lead rapporteur',
    );
  });

  it('reads the lead from the key where there is one, whatever the name', () => {
    expect(
      describeRole({
        role_name: 'Juhtiv raportöör',
        role_key: 'lead_rapporteur',
        is_lead: true,
      }),
    ).toBe('Juhtiv raportöör');
    expect(
      describeRole({
        role_name: 'Panel chair',
        role_key: 'panel_chair',
        is_lead: true,
      }),
    ).toBe('Panel chair (lead)');
  });
});
