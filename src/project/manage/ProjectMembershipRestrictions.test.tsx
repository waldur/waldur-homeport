import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { customersRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { useProject, useUser } from '@/workspace/hooks';

import { ProjectMembershipRestrictions } from './ProjectMembershipRestrictions';

const project = {
  uuid: 'project-uuid',
  customer_uuid: 'customer-uuid',
  is_removed: false,
} as any;

const renderTab = (value) => {
  vi.mocked(useProject).mockReturnValue(value);
  renderWithProviders(<ProjectMembershipRestrictions project={value} />);
};

describe('ProjectMembershipRestrictions edit controls', () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({
      is_staff: true,
      permissions: [],
    } as any);
    vi.mocked(customersRetrieve).mockResolvedValue({
      data: { uuid: 'customer-uuid' },
    } as any);
  });

  it('lets staff edit the restrictions', async () => {
    renderTab(project);
    expect(await screen.findByTestId('property-list')).not.toHaveAttribute(
      'data-hide-actions',
    );
  });

  it('shows those of a removed project read-only', async () => {
    renderTab({ ...project, is_removed: true });
    expect(await screen.findByTestId('property-list')).toHaveAttribute(
      'data-hide-actions',
      'true',
    );
  });
});
