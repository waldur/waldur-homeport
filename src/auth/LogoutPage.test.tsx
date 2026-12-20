import { render } from '@testing-library/react';
import { useRouter } from '@uirouter/react';
import { describe, expect, it, vi } from 'vitest';
import { apiAuthLogout } from 'waldur-js-client';

import { closeDesktopNotifications } from '@/matrix/chat/desktopNotifications';

import { LogoutPage } from './LogoutPage';

vi.mock('@/matrix/chat/desktopNotifications', () => ({
  closeDesktopNotifications: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/realtime/useRealtimeConnection', () => ({
  teardownRealtimeConsumers: vi.fn(() => Promise.resolve()),
}));
vi.mock('./authNavigation', () => ({ clearAuthCache: vi.fn() }));

describe('LogoutPage', () => {
  // A redirect to the identity provider's logout URL unloads the page before
  // the chat's own close on user change can run, and a click on one left
  // behind opens the previous user's room. jsdom can't follow that redirect
  // (document.location can't be mocked), so this takes the in-app branch,
  // which passes the same line.
  it('closes desktop notifications before leaving', async () => {
    const { go } = useRouter().stateService;
    vi.mocked(go).mockClear();
    let leftAtClose: boolean | undefined;
    vi.mocked(closeDesktopNotifications).mockImplementation(() => {
      leftAtClose = vi.mocked(go).mock.calls.length > 0;
      return Promise.resolve();
    });
    vi.mocked(apiAuthLogout).mockResolvedValue({ data: {} } as Awaited<
      ReturnType<typeof apiAuthLogout>
    >);

    render(<LogoutPage />);

    await vi.waitFor(() => expect(go).toHaveBeenCalledWith('login'));
    expect(closeDesktopNotifications).toHaveBeenCalledTimes(1);
    expect(closeDesktopNotifications).toHaveBeenCalledWith();
    expect(leftAtClose).toBe(false);
  });

  it('forgets what the user kept in the tab', () => {
    sessionStorage.setItem('waldur/user-session/app/draft:u1:c1', '{}');
    vi.mocked(apiAuthLogout).mockResolvedValue({ data: {} } as Awaited<
      ReturnType<typeof apiAuthLogout>
    >);

    render(<LogoutPage />);

    expect(
      sessionStorage.getItem('waldur/user-session/app/draft:u1:c1'),
    ).toBeNull();
    sessionStorage.clear();
  });
});
