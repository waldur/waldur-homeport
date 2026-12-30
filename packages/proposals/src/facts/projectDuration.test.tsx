import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { PropsWithChildren } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsResourcesList,
  proposalPublicCallsRetrieve,
} from 'waldur-js-client';

import { useProjectDuration } from './projectDuration';

const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

const givenCall = (fixed_duration_in_days: number | null) =>
  vi
    .mocked(proposalPublicCallsRetrieve)
    .mockResolvedValue({ data: { fixed_duration_in_days } } as any);

describe('useProjectDuration', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsResourcesList).mockResolvedValue({
      data: [],
      response: { headers: new Headers() },
    } as any);
  });

  it("reads the call's fixed duration when the applicant chose none", async () => {
    givenCall(365);
    const { result } = renderHook(
      () => useProjectDuration({ uuid: 'p', call_uuid: 'c' }),
      { wrapper },
    );
    await waitFor(() => expect(result.current).toEqual({ days: 365 }));
  });

  it('reads the length the applicant chose where the call fixes none', () => {
    givenCall(null);
    const { result } = renderHook(
      () =>
        useProjectDuration({
          uuid: 'p',
          call_uuid: 'c',
          requested_duration_months: 12,
        }),
      { wrapper },
    );
    expect(result.current).toEqual({ months: 12 });
  });

  it('asks for nothing before the proposal is loaded', () => {
    vi.mocked(proposalPublicCallsRetrieve).mockClear();
    const { result } = renderHook(() => useProjectDuration(undefined), {
      wrapper,
    });
    expect(result.current).toBeNull();
    expect(proposalPublicCallsRetrieve).not.toHaveBeenCalled();
  });
});
