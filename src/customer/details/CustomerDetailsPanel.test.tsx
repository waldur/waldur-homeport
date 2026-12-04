import { screen } from '@testing-library/react';
import { useCurrentStateAndParams, useRouter } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { CustomerDetailsPanel } from './CustomerDetailsPanel';

const customer = {
  uuid: 'customer-uuid',
  name: 'Acme',
  grace_period_days: 14,
  default_affiliations: [],
} as any;

const renderSettings = () => {
  vi.mocked(useCurrentStateAndParams).mockReturnValue({
    state: { name: 'organization.details' },
    params: { section: 'settings' },
  } as any);
  return renderWithProviders(
    <CustomerDetailsPanel customer={customer} callback={vi.fn()} canUpdate />,
  );
};

describe('CustomerDetailsPanel grace period', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useRouter).mockReturnValue({
      stateService: { go: vi.fn() },
    } as any);
  });

  it('shows the organization grace period to an owner without an edit control', () => {
    vi.mocked(useUser).mockReturnValue({ is_staff: false } as any);
    renderSettings();

    expect(screen.getByText('Default grace period (days)')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: 'Edit Default grace period (days)',
      }),
    ).not.toBeInTheDocument();
  });

  it('lets staff edit the organization grace period', () => {
    vi.mocked(useUser).mockReturnValue({ is_staff: true } as any);
    renderSettings();

    expect(
      screen.getByRole('button', {
        name: 'Edit Default grace period (days)',
      }),
    ).toBeInTheDocument();
  });
});
