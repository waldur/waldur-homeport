import { retryServerErrors } from '@/core/queryRetry';
import {
  createTestQueryClient,
  renderHookWithProviders,
  renderWithProviders,
} from '@/test/harness';
import { act, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useTableQuery } from './useTableQuery';

// The app's default rule, with no delay between attempts.
const createRetryClient = () =>
  createTestQueryClient({
    defaultOptions: {
      queries: { retry: retryServerErrors(), retryDelay: 0 },
    },
  });

const options = (fetchData, retry?) => ({
  table: 'retry-test',
  fetchData,
  retry,
  currentPage: 1,
  pageSize: 10,
  query: '',
  sorting: { field: null, mode: undefined },
  activeColumns: {},
});

const failingWith = (status: number) =>
  vi.fn(() => Promise.reject({ response: { status }, status }));

const runUntilError = async (fetchData, retry?) => {
  const { result } = renderHookWithProviders(
    () => useTableQuery(options(fetchData, retry) as any),
    { queryClient: createRetryClient() },
  );
  await waitFor(() => expect(result.current.error).toBeTruthy());
};

describe('useTableQuery retry', () => {
  it('retries a server error as often as the table says', async () => {
    const fetchData = failingWith(500);
    await runUntilError(fetchData, retryServerErrors(1));
    expect(fetchData).toHaveBeenCalledTimes(2);
  });

  it('keeps the client default without a table setting', async () => {
    const fetchData = failingWith(500);
    await runUntilError(fetchData);
    expect(fetchData).toHaveBeenCalledTimes(4);
  });

  it('never retries a 4xx, with or without a table setting', async () => {
    const own = failingWith(404);
    await runUntilError(own, retryServerErrors(1));
    expect(own).toHaveBeenCalledTimes(1);

    const fallback = failingWith(403);
    await runUntilError(fallback);
    expect(fallback).toHaveBeenCalledTimes(1);
  });
});

describe('useTableQuery while the next page loads', () => {
  const pending = () => new Promise<never>(() => undefined);
  const page = (name: string) => ({ rows: [{ uuid: name }], resultCount: 2 });

  it("keeps the table's last rows until the next page arrives", async () => {
    let next: (value) => void;
    const fetchData = vi
      .fn()
      .mockResolvedValueOnce(page('first'))
      .mockReturnValueOnce(new Promise((resolve) => (next = resolve)));
    let currentPage = 1;
    const { result, rerender } = renderHookWithProviders(() =>
      useTableQuery({ ...options(fetchData), currentPage } as any),
    );
    await waitFor(() =>
      expect(result.current.data?.rows).toEqual([{ uuid: 'first' }]),
    );

    currentPage = 2;
    rerender();
    await waitFor(() => expect(result.current.isFetching).toBe(true));
    expect(result.current.data?.rows).toEqual([{ uuid: 'first' }]);

    next(page('second'));
    await waitFor(() =>
      expect(result.current.data?.rows).toEqual([{ uuid: 'second' }]),
    );
  });

  it("does not show another table's rows", async () => {
    const fetchData = vi
      .fn()
      .mockResolvedValueOnce(page('first'))
      .mockReturnValueOnce(pending());
    let table = 'one';
    const { result, rerender } = renderHookWithProviders(() =>
      useTableQuery({ ...options(fetchData), table } as any),
    );
    await waitFor(() => expect(result.current.data?.rows).toHaveLength(1));

    table = 'two';
    rerender();
    await waitFor(() => expect(result.current.isFetching).toBe(true));
    expect(result.current.data).toBeUndefined();
  });
});

describe('useTableQuery explicit fetch', () => {
  const page = (name: string) => ({ rows: [{ uuid: name }], resultCount: 1 });

  it("reloads afresh after a caller's change, not joining a fetch already under way", async () => {
    let late: (value) => void;
    const fetchData = vi
      .fn()
      .mockResolvedValueOnce(page('before'))
      .mockReturnValueOnce(new Promise((resolve) => (late = resolve)))
      .mockResolvedValueOnce(page('after'));
    const queryClient = createTestQueryClient();
    const { result } = renderHookWithProviders(
      () => useTableQuery(options(fetchData) as any),
      { queryClient },
    );
    await waitFor(() =>
      expect(result.current.data?.rows).toEqual([{ uuid: 'before' }]),
    );

    // A background refetch, started before the caller's change was saved.
    act(() => {
      queryClient.refetchQueries({ queryKey: ['table'] });
    });
    await waitFor(() => expect(fetchData).toHaveBeenCalledTimes(2));
    act(() => result.current.refetch());

    await waitFor(() =>
      expect(result.current.data?.rows).toEqual([{ uuid: 'after' }]),
    );
    expect(fetchData).toHaveBeenCalledTimes(3);
    late(page('stale'));
  });

  // BaseTable, a child of the component that holds the query, fetches in
  // its effects after a page change: before the query has taken the new key.
  const RefetchOnPage = ({ currentPage, refetch }) => {
    useEffect(() => refetch(), [currentPage]);
    return null;
  };
  const TableProbe = ({ fetchData, currentPage, onQuery }) => {
    const query = useTableQuery({ ...options(fetchData), currentPage } as any);
    onQuery(query);
    return <RefetchOnPage currentPage={currentPage} refetch={query.refetch} />;
  };

  it('leaves a key change to the query, with the fetchData of now', async () => {
    const version = (v: string) =>
      vi.fn((request) => Promise.resolve(page(`${v}-p${request.currentPage}`)));
    const first = version('v1');
    const second = version('v2');
    let rows;
    const onQuery = (query) => (rows = query.data?.rows);
    const { rerender } = renderWithProviders(
      <TableProbe fetchData={first} currentPage={1} onQuery={onQuery} />,
    );
    await waitFor(() => expect(rows).toEqual([{ uuid: 'v1-p1' }]));
    rerender(
      <TableProbe fetchData={first} currentPage={2} onQuery={onQuery} />,
    );
    await waitFor(() => expect(rows).toEqual([{ uuid: 'v1-p2' }]));

    // New rows in memory, and back to a page fetched before.
    rerender(
      <TableProbe fetchData={second} currentPage={1} onQuery={onQuery} />,
    );
    await waitFor(() => expect(rows).toEqual([{ uuid: 'v2-p1' }]));
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
