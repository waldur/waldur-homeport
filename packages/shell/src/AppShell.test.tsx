import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  externalLinksList,
  myNotificationsSummaryRetrieve,
  usersMeRetrieve,
} from 'waldur-js-client';

import { AppShell } from './AppShell';

const renderShell = (available: boolean, features = {}) => {
  vi.mocked(usersMeRetrieve).mockResolvedValue({
    data: {
      uuid: 'u1',
      permissions: [],
      micro_apps: { demo: available },
      features,
    },
  } as any);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AppShell
        appName="demo"
        app={{ title: 'Demo app' }}
        sidebarContent={<span>Navigation</span>}
        orgSwitcher={<span>Switcher</span>}
      >
        <span>Page</span>
      </AppShell>
    </QueryClientProvider>,
  );
};

describe('AppShell', () => {
  beforeEach(() => {
    vi.mocked(externalLinksList).mockResolvedValue({ data: [] } as any);
  });

  it('shows the page, the navigation and the switcher of an available app', async () => {
    renderShell(true);
    expect(await screen.findByText('Page')).toBeInTheDocument();
    expect(screen.getByText('Navigation')).toBeInTheDocument();
    expect(screen.getByText('Switcher')).toBeInTheDocument();
  });

  it('leaves only its name and an explanation of one that is not', async () => {
    renderShell(false);
    expect(
      await screen.findByText('This app is not available to you'),
    ).toBeInTheDocument();
    expect(screen.getByText('Demo app')).toBeInTheDocument();
    expect(screen.queryByText('Page')).not.toBeInTheDocument();
    expect(screen.queryByText('Navigation')).not.toBeInTheDocument();
    expect(screen.queryByText('Switcher')).not.toBeInTheDocument();
  });

  it('shows the bell only where the notification inbox is on', async () => {
    vi.mocked(myNotificationsSummaryRetrieve).mockResolvedValue({
      data: { unseen: 0, new_since_last_visit: 0 },
    } as any);
    const { unmount } = renderShell(true);
    await screen.findByText('Page');
    expect(
      screen.queryByRole('button', { name: 'Notifications' }),
    ).not.toBeInTheDocument();
    unmount();

    renderShell(true, { user: { show_notification_inbox: true } });
    expect(
      await screen.findByRole('button', { name: 'Notifications' }),
    ).toBeInTheDocument();
  });
});
