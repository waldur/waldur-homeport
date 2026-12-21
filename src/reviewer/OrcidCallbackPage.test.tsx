import { render, screen, waitFor } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  reviewerProfilesConnectOrcidCallback,
  reviewerProfilesMeRetrieve,
} from 'waldur-js-client';

import { router } from '@/router';

const { mockTakeReturn } = vi.hoisted(() => ({ mockTakeReturn: vi.fn() }));

vi.mock('waldur-proposals', () => ({ takeOrcidReturn: mockTakeReturn }));

vi.mock('@/navigation/title', () => ({ useTitle: () => undefined }));

vi.mock('@/core/Panel', () => ({
  Panel: ({ children }) => <div>{children}</div>,
}));

import { OrcidCallbackPage } from './OrcidCallbackPage';

describe('OrcidCallbackPage', () => {
  const replace = vi.fn();
  const mockMe = vi.mocked(reviewerProfilesMeRetrieve);
  const mockCallback = vi.mocked(reviewerProfilesConnectOrcidCallback);
  const mockGo = vi.mocked(router.stateService.go);
  const withParams = (params: Record<string, string>) =>
    vi.mocked(useCurrentStateAndParams).mockReturnValue({ params } as any);

  beforeEach(() => {
    vi.clearAllMocks();
    mockMe.mockResolvedValue({ data: { uuid: 'profile-uuid' } } as any);
    mockCallback.mockResolvedValue({ data: {} } as any);
    mockGo.mockResolvedValue(undefined as any);
    mockTakeReturn.mockReturnValue(undefined);
    vi.stubGlobal('location', { ...window.location, replace });
  });

  it('posts the code and state for the caller profile and returns them', async () => {
    withParams({ code: 'abc', state: 'signed' });
    mockTakeReturn.mockReturnValue('/expert-workspace/profile/');

    render(<OrcidCallbackPage />);

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/expert-workspace/profile/'),
    );
    expect(mockCallback).toHaveBeenCalledWith({
      path: { uuid: 'profile-uuid' },
      body: { code: 'abc', state: 'signed' },
    });
  });

  it('goes to the portal profile when nothing remembers where it started', async () => {
    withParams({ code: 'abc', state: 'signed' });

    render(<OrcidCallbackPage />);

    await waitFor(() =>
      expect(mockGo).toHaveBeenCalledWith(
        'profile-manage',
        { tab: 'reviewer-profile' },
        { location: 'replace' },
      ),
    );
  });

  it('links nothing when ORCID access was denied', async () => {
    withParams({ error: 'access_denied' });

    render(<OrcidCallbackPage />);

    expect(
      await screen.findByText(
        'ORCID access was not granted, so nothing was linked.',
      ),
    ).toBeTruthy();
    expect(mockCallback).not.toHaveBeenCalled();
  });

  it('shows why the backend refused the connection', async () => {
    withParams({ code: 'abc', state: 'forged' });
    mockCallback.mockRejectedValue({
      response: {
        data: {
          state: ['The ORCID connection has expired. Please start again.'],
        },
      },
    });

    render(<OrcidCallbackPage />);

    expect(
      await screen.findByText(
        'The ORCID connection has expired. Please start again.',
      ),
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});
