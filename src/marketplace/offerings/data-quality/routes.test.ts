import { describe, expect, it } from 'vitest';

import { states } from '@/states';

describe('offering data quality route', () => {
  const state = states.find(
    (item) => item.name === 'organization-offering-data-quality',
  );

  it('is an organization page', () => {
    expect(state?.parent).toBe('organization');
    expect(state.data.breadcrumb()).toBe('Offering data quality');
  });

  it('is shown only to service provider organizations', () => {
    const [isProvider] = state.data.permissions;
    const withCustomer = (customer) => ({ workspace: { customer } }) as any;
    expect(isProvider(withCustomer({ is_service_provider: true }))).toBe(true);
    expect(isProvider(withCustomer({ is_service_provider: false }))).toBe(
      false,
    );
    expect(isProvider(withCustomer(undefined))).toBe(false);
  });
});
