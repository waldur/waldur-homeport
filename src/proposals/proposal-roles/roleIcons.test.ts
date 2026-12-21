import { describe, expect, it } from 'vitest';

import { evaluatorRoleIcons } from './roleIcons';

describe('evaluatorRoleIcons', () => {
  it('gives every role of a call an icon of its own', () => {
    const roles = [
      { uuid: '1', key: 'own_role' },
      { uuid: '2', key: 'rapporteur' },
      { uuid: '3', key: 'consensus_expert' },
      { uuid: '4', key: 'domain_panel_chair' },
      { uuid: '5', key: 'review_panel_chair' },
      { uuid: '6' },
    ];
    expect(new Set(Object.values(evaluatorRoleIcons(roles))).size).toBe(6);
  });
});
