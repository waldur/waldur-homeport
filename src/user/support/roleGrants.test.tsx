import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';

import { ROLE_GRANTS_LIMIT, RoleGrantsField } from './RoleGrantsField';
import {
  formatRoleGrant,
  formatRoleGrantsText,
  getDefaultScopeRoleColumns,
  getRoleOptionGroups,
  groupRoleGrants,
} from './utils';

const roles = [
  {
    uuid: 'r-owner',
    name: 'CUSTOMER.OWNER',
    description: 'Organization owner',
    content_type: 'customer',
    is_active: true,
  },
  {
    uuid: 'r-admin',
    name: 'PROJECT.ADMIN',
    description: 'Project administrator',
    content_type: 'project',
    is_active: true,
  },
  {
    uuid: 'r-call-manager',
    name: 'CALL.MANAGER',
    description: 'Call manager',
    content_type: 'call',
    is_active: true,
  },
  {
    uuid: 'r-call-reviewer',
    name: 'CALL.REVIEWER',
    description: 'Call reviewer',
    content_type: 'call',
    is_active: true,
  },
  {
    uuid: 'r-proposal-member',
    name: 'PROPOSAL.MEMBER',
    description: 'Proposal member',
    content_type: 'proposal',
    is_active: true,
  },
  {
    uuid: 'r-offering-manager',
    name: 'OFFERING.MANAGER',
    description: 'Offering manager',
    content_type: 'offering',
    is_active: true,
  },
  {
    uuid: 'r-old',
    name: 'CALL.OLD',
    description: 'Retired call role',
    content_type: 'call',
    is_active: false,
  },
] as any[];

const grant = (role_name, scope_type, scope_name, extra = {}) => ({
  role_name,
  role_description: '',
  scope_type,
  scope_name,
  scope_uuid: `${scope_type}-${scope_name}`,
  ...extra,
});

const callManager = [1, 2, 3, 4, 5, 6, 7].map((n) =>
  grant('CALL.MANAGER', 'call', `Call ${n}`),
);

let originalRoles;

beforeEach(() => {
  originalRoles = ENV.roles;
  ENV.roles = roles;
});

afterEach(() => {
  ENV.roles = originalRoles;
});

describe('formatRoleGrant', () => {
  it('names the role and the scope', () => {
    expect(formatRoleGrant(grant('CALL.MANAGER', 'call', 'Physics 2026'))).toBe(
      'Call manager · Physics 2026',
    );
  });

  it('names a project with its organization', () => {
    expect(
      formatRoleGrant(
        grant('PROJECT.ADMIN', 'project', 'Beeline', {
          customer_name: 'Tomson',
        }),
      ),
    ).toBe('Project administrator · Tomson / Beeline');
  });

  it('falls back to the description carried by the grant', () => {
    expect(
      formatRoleGrant(
        grant('CUSTOM.ROLE', 'call', 'X', { role_description: 'Custom' }),
      ),
    ).toBe('Custom · X');
  });
});

describe('groupRoleGrants', () => {
  it('groups by scope type, organizations and projects first', () => {
    const groups = groupRoleGrants([
      grant('CALL.MANAGER', 'call', 'B'),
      grant('OFFERING.MANAGER', 'offering', 'VM'),
      grant('CUSTOMER.OWNER', 'customer', 'Acme'),
      grant('CALL.REVIEWER', 'call', 'A'),
      grant('PROPOSAL.MEMBER', 'proposal', 'P1'),
      grant('PROJECT.ADMIN', 'project', 'Beeline'),
    ]);
    expect(groups.map((group) => group.scopeType)).toEqual([
      'customer',
      'project',
      'call',
      'proposal',
      'offering',
    ]);
    expect(groups[2].label).toBe('Call');
    expect(groups[2].grants.map(formatRoleGrant)).toEqual([
      'Call manager · B',
      'Call reviewer · A',
    ]);
  });

  it('keeps only the asked scope types', () => {
    const groups = groupRoleGrants(
      [
        grant('CALL.MANAGER', 'call', 'B'),
        grant('CUSTOMER.OWNER', 'customer', 'Acme'),
      ],
      ['call'],
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].scopeType).toBe('call');
  });

  it('copes with a user without permissions', () => {
    expect(groupRoleGrants(undefined)).toEqual([]);
  });
});

describe('formatRoleGrantsText', () => {
  it('writes the grouped grants as text', () => {
    expect(
      formatRoleGrantsText([
        grant('CALL.MANAGER', 'call', 'Physics'),
        grant('CUSTOMER.OWNER', 'customer', 'Acme'),
        grant('CALL.REVIEWER', 'call', 'Chemistry'),
      ]),
    ).toBe(
      'Organization: Organization owner · Acme; Call: Call manager · Physics, Call reviewer · Chemistry',
    );
  });

  it('leaves out the group label for one scope type', () => {
    expect(
      formatRoleGrantsText(
        [
          grant('CALL.MANAGER', 'call', 'Physics'),
          grant('CUSTOMER.OWNER', 'customer', 'Acme'),
        ],
        ['call'],
      ),
    ).toBe('Call manager · Physics');
  });

  it('writes a dash for no grants', () => {
    expect(formatRoleGrantsText([], ['call'])).toBe('—');
  });
});

describe('getRoleOptionGroups', () => {
  it('lists active roles grouped by scope type', () => {
    const groups = getRoleOptionGroups(roles);
    expect(groups.map((group) => group.label)).toEqual([
      'Organization',
      'Project',
      'Call',
      'Proposal',
      'Offering',
    ]);
    expect(groups[2].options.map((role) => role.uuid)).toEqual([
      'r-call-manager',
      'r-call-reviewer',
    ]);
  });
});

describe('RoleGrantsField', () => {
  it('shows each role without hover, grouped by scope', () => {
    renderWithProviders(
      <RoleGrantsField
        row={
          {
            permissions: [
              grant('CALL.MANAGER', 'call', 'Physics'),
              grant('CUSTOMER.OWNER', 'customer', 'Acme'),
            ],
          } as any
        }
      />,
    );
    expect(screen.getByText('Call manager · Physics')).toBeInTheDocument();
    expect(screen.getByText('Organization owner · Acme')).toBeInTheDocument();
    expect(screen.getAllByTestId('role-grant-group')).toHaveLength(2);
  });

  it('folds a long list behind "+N more"', async () => {
    renderWithProviders(
      <RoleGrantsField row={{ permissions: callManager } as any} />,
    );
    const hidden = callManager.length - ROLE_GRANTS_LIMIT;
    expect(screen.getAllByText(/^Call manager · Call/)).toHaveLength(
      ROLE_GRANTS_LIMIT,
    );
    await userEvent.click(screen.getByText(`+${hidden} more`));
    expect(screen.getAllByText(/^Call manager · Call/)).toHaveLength(
      callManager.length,
    );
  });

  it('shows a dash without grants', () => {
    renderWithProviders(<RoleGrantsField row={{ permissions: [] } as any} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

describe('getDefaultScopeRoleColumns', () => {
  let originalPlugins;

  beforeEach(() => {
    originalPlugins = ENV.plugins;
  });

  afterEach(() => {
    ENV.plugins = originalPlugins;
  });

  const withMode = (mode?: string) => {
    ENV.plugins = {
      ...originalPlugins,
      WALDUR_CORE: {
        ...originalPlugins?.WALDUR_CORE,
        SERVICE_ACCESS_MODE: mode,
      },
    } as any;
  };

  it.each([
    ['calls', ['call_roles', 'proposal_roles']],
    ['both', ['call_roles', 'proposal_roles']],
    [undefined, ['call_roles', 'proposal_roles']],
    ['marketplace', []],
  ])('in %s mode shows %j', (mode, expected) => {
    withMode(mode);
    expect(getDefaultScopeRoleColumns()).toEqual(expected);
  });
});
