import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalRequestedOfferingsList } from 'waldur-js-client';

import { useRequestedOfferings } from './queries';

const listMock = vi.mocked(proposalRequestedOfferingsList);

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider
    client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
  >
    {children}
  </QueryClientProvider>
);

describe('useRequestedOfferings', () => {
  beforeEach(() => {
    listMock.mockReset();
    listMock.mockResolvedValue({
      data: [{ uuid: 'ro-1' }],
      response: {
        headers: new Headers({
          'content-type': 'application/json',
          'x-result-count': '1',
        }),
      },
    } as any);
  });

  it('lists the waiting invitations of the selected provider', async () => {
    const { result } = renderHook(
      () => useRequestedOfferings('provider-1', ['requested']),
      { wrapper },
    );
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(listMock.mock.calls[0][0].query).toMatchObject({
      provider_uuid: 'provider-1',
      state: ['requested'],
    });
  });

  it('counts nothing without a provider, rather than every call the user can see', () => {
    const { result } = renderHook(
      () => useRequestedOfferings(undefined, ['requested']),
      { wrapper },
    );
    expect(result.current.data).toBeUndefined();
    expect(result.current.isLoading).toBe(false);
    expect(listMock).not.toHaveBeenCalled();
  });
});
