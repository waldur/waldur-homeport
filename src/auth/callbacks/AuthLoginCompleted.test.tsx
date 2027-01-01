import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  redirectOnSuccess: vi.fn(),
  forgetReturnUrl: vi.fn(),
  checkAndRequest: vi.fn(),
  redirectRemove: vi.fn(),
}));

vi.mock('../AuthService', () => ({
  exchangeToken: vi.fn(() => Promise.resolve('api-token')),
  loginUser: vi.fn(() => Promise.resolve()),
}));
vi.mock('../authNavigation', () => ({
  redirectOnSuccess: mocks.redirectOnSuccess,
  forgetReturnUrl: mocks.forgetReturnUrl,
}));
vi.mock('@/invitations/join-organization/submission', () => ({
  useRequestToAccessOrganization: () => ({
    checkAndRequest: mocks.checkAndRequest,
  }),
}));
vi.mock('@/core/StorageManager', () => ({
  RedirectStorage: { remove: mocks.redirectRemove },
}));

import { AuthLoginCompleted } from './AuthLoginCompleted';

describe('AuthLoginCompleted', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forgets the stored redirects when an organization join took over', async () => {
    mocks.checkAndRequest.mockResolvedValue(true);

    render(<AuthLoginCompleted />);

    await waitFor(() => expect(mocks.forgetReturnUrl).toHaveBeenCalled());
    expect(mocks.redirectRemove).toHaveBeenCalled();
    expect(mocks.redirectOnSuccess).not.toHaveBeenCalled();
  });

  it('redirects as usual otherwise, and leaves them to it', async () => {
    mocks.checkAndRequest.mockResolvedValue(false);

    render(<AuthLoginCompleted />);

    await waitFor(() => expect(mocks.redirectOnSuccess).toHaveBeenCalled());
    expect(mocks.forgetReturnUrl).not.toHaveBeenCalled();
    expect(mocks.redirectRemove).not.toHaveBeenCalled();
  });
});
