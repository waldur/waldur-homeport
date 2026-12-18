import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { myNotificationsSummaryRetrieve } from 'waldur-js-client';

import { StatCardGrid } from 'waldur-ui';

import { ENV } from '@/core/config';

import { useNewNotificationsStat } from './useNewNotificationsStat';

const Stat = () => {
  const stat = useNewNotificationsStat();
  return <StatCardGrid stats={stat ? [stat] : []} />;
};

const renderStat = (newSinceLastVisit: number) => {
  vi.mocked(myNotificationsSummaryRetrieve).mockResolvedValue({
    data: { unseen: 5, new_since_last_visit: newSinceLastVisit },
  } as any);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <Stat />
    </QueryClientProvider>,
  );
};

describe('useNewNotificationsStat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ENV.FEATURES = { user: { show_notification_inbox: true } };
  });

  it('is left out, and asks for nothing, while the inbox is off', () => {
    ENV.FEATURES = { user: {} };
    renderStat(3);
    expect(myNotificationsSummaryRetrieve).not.toHaveBeenCalled();
    expect(screen.queryByText('New notifications')).not.toBeInTheDocument();
  });

  it('counts what arrived since the last visit', async () => {
    renderStat(3);
    expect(await screen.findByText('New notifications')).toBeInTheDocument();
    expect(screen.getByTestId('stat-card-value')).toHaveTextContent('3');
  });

  it('is left out when none are new', async () => {
    renderStat(0);
    await vi.waitFor(() =>
      expect(myNotificationsSummaryRetrieve).toHaveBeenCalled(),
    );
    expect(screen.queryByText('New notifications')).not.toBeInTheDocument();
  });
});
