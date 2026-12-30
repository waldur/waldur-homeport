import { describe, expect, it, vi } from 'vitest';

import { retryWhileBusy } from './queries';

const busy = Object.assign(new Error('busy'), { status: 429 });

describe('retryWhileBusy', () => {
  it('calls again while the backend is busy with another preview', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(busy)
      .mockRejectedValueOnce(busy)
      .mockResolvedValue('sent');
    await expect(retryWhileBusy(request, 0)).resolves.toBe('sent');
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('gives up after five busy answers', async () => {
    const request = vi.fn().mockRejectedValue(busy);
    await expect(retryWhileBusy(request, 0)).rejects.toBe(busy);
    expect(request).toHaveBeenCalledTimes(6);
  });

  it('does not wait out the rate limit', async () => {
    const throttled = Object.assign(new Error('throttled'), {
      status: 429,
      detail: 'Request was throttled. Expected available in 42 seconds.',
    });
    const request = vi.fn().mockRejectedValue(throttled);
    await expect(retryWhileBusy(request, 0)).rejects.toBe(throttled);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not repeat any other failure', async () => {
    const invalid = Object.assign(new Error('invalid'), { status: 400 });
    const request = vi.fn().mockRejectedValue(invalid);
    await expect(retryWhileBusy(request, 0)).rejects.toBe(invalid);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
