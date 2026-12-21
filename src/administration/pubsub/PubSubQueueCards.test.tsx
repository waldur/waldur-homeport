import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { PubSubDeadLetterQueueCard } from './PubSubDeadLetterQueueCard';
import { PubSubTopQueuesCard } from './PubSubTopQueuesCard';

vi.mock('./api', () => ({
  getDeadLetterQueue: vi.fn(() => Promise.reject(new Error('503'))),
  getTopQueues: vi.fn(() => Promise.reject(new Error('503'))),
}));

describe('PubSub queue cards with the broker unreachable', () => {
  it('says the dead letter queue could not be read', async () => {
    renderWithProviders(<PubSubDeadLetterQueueCard />);
    expect(await screen.findByText('Unavailable')).toBeTruthy();
    expect(screen.queryByText('Loading...')).toBeNull();
  });

  it('says the queues could not be read rather than that there are none', async () => {
    renderWithProviders(<PubSubTopQueuesCard />);
    expect(await screen.findByText('Unavailable')).toBeTruthy();
    expect(screen.getByText('Failed to load queue stats.')).toBeTruthy();
    expect(screen.queryByText('No queues found.')).toBeNull();
  });
});
