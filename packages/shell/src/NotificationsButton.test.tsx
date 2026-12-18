import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { myNotificationsSummaryRetrieve } from 'waldur-js-client';

import { NotificationsButton } from './NotificationsButton';

const renderButton = (unseen: number, onClick = vi.fn()) => {
  vi.mocked(myNotificationsSummaryRetrieve).mockResolvedValue({
    data: { unseen, new_since_last_visit: 0 },
  } as any);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationsButton onClick={onClick} />
    </QueryClientProvider>,
  );
  return onClick;
};

describe('NotificationsButton', () => {
  it('says how many are unread', async () => {
    renderButton(3);
    expect(
      await screen.findByRole('button', { name: 'Notifications, 3 unread' }),
    ).toBeInTheDocument();
  });

  it('is plain when nothing is unread', async () => {
    renderButton(0);
    expect(
      await screen.findByRole('button', { name: 'Notifications' }),
    ).toBeInTheDocument();
  });

  it('opens the notifications', async () => {
    const onClick = renderButton(0);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Notifications' }),
    );
    expect(onClick).toHaveBeenCalled();
  });
});
