import '@testing-library/jest-dom';
import { screen } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usersRetrieve } from 'waldur-js-client';

import { goToNotFound } from '@/error/utils';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { UserDetailsPage } from './UserDetailsPage';

vi.mock('@/error/utils', () => ({ goToNotFound: vi.fn() }));
vi.mock('@/navigation/slots', () => ({
  LayoutSlot: ({ children }) => children,
}));
vi.mock('./dashboard/UserProfileHero', () => ({
  UserProfileHero: () => <div>Profile header</div>,
}));

describe('UserDetailsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'profile.verification-details' },
      params: { uuid: 'application-1' },
    } as any);
  });

  it.each([
    ['an applicant', { uuid: 'user-1' }],
    ['staff', { uuid: 'user-1', is_staff: true }],
  ])(
    'does not read the id of an application as a user for %s',
    (_, currentUser) => {
      vi.mocked(useUser).mockReturnValue(currentUser as any);

      renderWithProviders(<UserDetailsPage />);

      expect(screen.getByText('Profile header')).toBeInTheDocument();
      expect(usersRetrieve).not.toHaveBeenCalled();
      expect(goToNotFound).not.toHaveBeenCalled();
    },
  );
});
