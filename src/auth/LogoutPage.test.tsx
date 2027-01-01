import { render } from '@testing-library/react';
import { useRouter } from '@uirouter/react';
import { describe, expect, it, vi } from 'vitest';
import { apiAuthLogout } from 'waldur-js-client';

import { closeDesktopNotifications } from '@/matrix/chat/desktopNotifications';
import { removePushSubscription } from '@/matrix/chat/pushSubscription';

import { forgetReturnUrl } from './authNavigation';
import { LogoutPage } from './LogoutPage';

vi.mock('@/matrix/chat/desktopNotifications', () => ({
  closeDesktopNotifications: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/matrix/chat/pushSubscription', () => ({
  removePushSubscription: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/realtime/useRealtimeConnection', () => ({
  teardownRealtimeConsumers: vi.fn(() => Promise.resolve()),
}));
vi.mock('./authNavigation', () => ({
  clearAuthCache: vi.fn(),
  forgetReturnUrl: vi.fn(),
}));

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

  // Otherwise the next person to sign in in this tab would be sent to the
  // micro-app the previous one was asked to return to.
  it("forgets a micro-app's waiting request to come back", async () => {
    const { go } = useRouter().stateService;
    vi.mocked(go).mockClear();
    vi.mocked(apiAuthLogout).mockResolvedValue({ data: {} } as Awaited<
      ReturnType<typeof apiAuthLogout>
    >);

    render(<LogoutPage />);

    await vi.waitFor(() => expect(go).toHaveBeenCalledWith('login'));
    expect(forgetReturnUrl).toHaveBeenCalled();
  });

  // The DELETE needs the token the logout request revokes, and the realtime
  // teardown finishing first must not let the logout go ahead without it.
  it('test_logout_removes_subscription_before_logout_request', async () => {
    let finishRemoval: () => void = () => undefined;
    vi.mocked(removePushSubscription).mockClear();
    vi.mocked(removePushSubscription).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishRemoval = resolve;
        }),
    );
    vi.mocked(apiAuthLogout).mockClear();
    vi.mocked(apiAuthLogout).mockResolvedValue({ data: {} } as Awaited<
      ReturnType<typeof apiAuthLogout>
    >);

    render(<LogoutPage />);

    await vi.waitFor(() =>
      expect(removePushSubscription).toHaveBeenCalledTimes(1),
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(apiAuthLogout).not.toHaveBeenCalled();

    finishRemoval();

    await vi.waitFor(() => expect(apiAuthLogout).toHaveBeenCalledTimes(1));
  });
});
