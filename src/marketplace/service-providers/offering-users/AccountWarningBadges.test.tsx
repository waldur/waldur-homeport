import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ENV } from '@/core/config';

import {
  AccountWarningBadges,
  canSeeAccountWarnings,
  exportAccountWarnings,
} from './AccountWarningBadges';

describe('AccountWarningBadges', () => {
  it('shows the most serious warning and counts the rest', () => {
    render(<AccountWarningBadges warnings={['restricted', 'no_username']} />);
    expect(
      screen.getByTestId('account-warning-no_username'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('account-warning-restricted'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('account-warnings-more')).toHaveTextContent('+1');
  });

  it('renders nothing without warnings', () => {
    const { container } = render(<AccountWarningBadges warnings={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows a code the frontend does not know yet as it is', () => {
    render(<AccountWarningBadges warnings={['brand_new' as any]} />);
    expect(screen.getByText('brand_new')).toBeInTheDocument();
  });

  it('exports labels', () => {
    expect(exportAccountWarnings(['no_username'])).toBeTruthy();
  });
});

describe('canSeeAccountWarnings', () => {
  // As on the API: who may fix an account (OFFERING.UPDATE_USER) sees its
  // warnings; a read-only role of the same organization does not.
  const withRoles = (...grants) => {
    (ENV as any).roles = [
      { name: 'CUSTOMER.OWNER', permissions: ['OFFERING.UPDATE_USER'] },
      { name: 'OFFERING.MANAGER', permissions: ['OFFERING.UPDATE_USER'] },
      { name: 'CUSTOMER.SUPPORT', permissions: [] },
    ];
    return {
      is_staff: false,
      is_support: false,
      permissions: grants.map(([role_name, scope_type, scope_uuid]) => ({
        role_name,
        scope_type,
        scope_uuid,
        customer_uuid: 'provider',
      })),
    } as any;
  };

  it('shows them to staff and support', () => {
    expect(canSeeAccountWarnings({ is_staff: true }, {})).toBe(true);
    expect(canSeeAccountWarnings({ is_support: true }, {})).toBe(true);
  });

  it('shows them to an owner of the provider', () => {
    const owner = withRoles(['CUSTOMER.OWNER', 'customer', 'provider']);
    expect(canSeeAccountWarnings(owner, { customerId: 'provider' })).toBe(true);
  });

  it('shows an offering manager their offering and the provider list', () => {
    const manager = withRoles(['OFFERING.MANAGER', 'offering', 'hpc']);
    const opts = { customerId: 'provider' };
    expect(canSeeAccountWarnings(manager, { ...opts, offeringId: 'hpc' })).toBe(
      true,
    );
    expect(canSeeAccountWarnings(manager, opts)).toBe(true);
    expect(
      canSeeAccountWarnings(manager, { ...opts, offeringId: 'storage' }),
    ).toBe(false);
  });

  it('hides them from a read-only role of the provider', () => {
    const reader = withRoles(['CUSTOMER.SUPPORT', 'customer', 'provider']);
    expect(canSeeAccountWarnings(reader, { customerId: 'provider' })).toBe(
      false,
    );
  });
});
