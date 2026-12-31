import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useIsStaff } from '../queries';

import { PortalWordingLink } from './PortalWordingLink';

vi.mock('../queries', () => ({ useIsStaff: vi.fn() }));

describe('PortalWordingLink', () => {
  it('leaves the wording being written open in its tab', () => {
    vi.mocked(useIsStaff).mockReturnValue(true);
    render(<PortalWordingLink />);
    const link = screen.getByRole('link', {
      name: "Edit the portal's wording",
    });
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('href')).toContain(
      '/support/notification-messages/',
    );
  });

  it('is for staff alone', () => {
    vi.mocked(useIsStaff).mockReturnValue(false);
    render(<PortalWordingLink />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
