import { describe, expect, it } from 'vitest';

import { getQueueHealth, getVhostHealth } from './RabbitMQQueueHealthBadge';

describe('getQueueHealth', () => {
  it('is healthy while a consumer reads the queue', () => {
    expect(getQueueHealth({ messages: 50000, consumers: 1 })).toBe('healthy');
  });

  it('grades the backlog of a queue nobody reads', () => {
    expect(getQueueHealth({ messages: 10, consumers: 0 })).toBe('warning');
    expect(getQueueHealth({ messages: 5000, consumers: 0 })).toBe('alert');
    expect(getQueueHealth({ messages: 50000, consumers: 0 })).toBe('critical');
  });

  // RabbitMQ without statistics lists queues with no consumer count: a
  // backlog then says nothing about whether anyone reads it.
  it('is unknown when the consumers are unknown', () => {
    expect(getQueueHealth({ messages: 50000, consumers: null })).toBe(
      'unknown',
    );
  });
});

describe('getVhostHealth', () => {
  it('takes the worst known status', () => {
    expect(
      getVhostHealth([
        { messages: 0, consumers: null },
        { messages: 5000, consumers: 0 },
      ]),
    ).toBe('alert');
  });

  it('is unknown when nothing is known to be wrong and something is unknown', () => {
    expect(
      getVhostHealth([
        { messages: 0, consumers: 1 },
        { messages: 0, consumers: null },
      ]),
    ).toBe('unknown');
  });

  it('is healthy when every queue is read', () => {
    expect(getVhostHealth([{ messages: 0, consumers: 1 }])).toBe('healthy');
  });
});
