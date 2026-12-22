import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';
import { useProject, useUser } from '@/workspace/hooks';

import { ProjectDashboard } from './ProjectDashboard';

const project = {
  uuid: 'project-uuid',
  customer_uuid: 'customer-uuid',
  description: 'About the project',
  staff_notes: 'Internal note',
  is_removed: false,
} as any;

describe('ProjectDashboard edit controls', () => {
  beforeEach(() => {
    vi.mocked(useUser).mockReturnValue({
      is_staff: true,
      permissions: [],
    } as any);
  });

  it('lets staff edit the description and the notes', () => {
    vi.mocked(useProject).mockReturnValue(project);
    renderWithProviders(<ProjectDashboard />);
    expect(screen.getAllByText('Edit')).toHaveLength(2);
  });

  it('offers no edit on a removed project', () => {
    vi.mocked(useProject).mockReturnValue({ ...project, is_removed: true });
    renderWithProviders(<ProjectDashboard />);
    expect(screen.getByText('Internal note')).toBeInTheDocument();
    expect(screen.queryByText('Edit')).not.toBeInTheDocument();
  });
});
