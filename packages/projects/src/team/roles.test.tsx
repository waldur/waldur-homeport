import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getRoleColor, RoleBadge } from './roles';

describe('RoleBadge', () => {
  it('names the role as people know it', () => {
    render(
      <RoleBadge
        roleName="PROPOSAL.MEMBER"
        role={{ name: 'PROPOSAL.MEMBER', description: 'Proposal member' }}
      />,
    );
    expect(screen.getByText('Proposal member')).toBeInTheDocument();
  });

  it('shows the bare name of a role the viewer cannot see', () => {
    render(<RoleBadge roleName="CUSTOMER.GONE" />);
    expect(screen.getByText('CUSTOMER.GONE')).toBeInTheDocument();
  });
});

describe('getRoleColor', () => {
  it('colours a copy of a built-in role like the original', () => {
    expect(
      getRoleColor('PROPOSAL.MANAGER.ACME', {
        name: 'PROPOSAL.MANAGER.ACME',
        template_name: 'PROPOSAL.MANAGER',
      }),
    ).toBe(getRoleColor('PROPOSAL.MANAGER', undefined));
  });
});
