import { hashKey, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { orderByFilter } from 'waldur-api-client';
import { useDebouncedValue } from 'waldur-ui';

import { Fetcher, Sorting, TableRequest } from './types';

interface UseTableQueryOptions {
  table: string;
  fetchData: Fetcher;
  filter?: Record<string, any>;
  staleTime?: number;
  retry?: boolean | ((failureCount: number, error: any) => boolean);
  meta?: Record<string, unknown>;
  queryField?: string;
  mandatoryFields?: string[];
  onFetch?: (rows: any[], totalCount: number, firstFetch: boolean) => void;
  // Redux state needed for request building
  currentPage: number;
  pageSize: number;
  query: string;
  sorting: Sorting & { loading?: boolean };
  activeColumns: Record<string, string[] | false>;
}

interface TableQueryData<RowType = any> {
  resultCount: number;
  resultCountCapped?: boolean;
  rows: RowType[];
  invalidPage?: boolean;
}

interface UseTableQueryResult<RowType = any> {
  data: TableQueryData<RowType> | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
  /** The filter the rows are fetched with, search included, without the
   * paging, ordering and field-selection params. */
  requestParams: Record<string, any>;
}

export function useTableQuery<RowType = any>(
  options: UseTableQueryOptions,
): UseTableQueryResult<RowType> {
  const {
    table,
    fetchData,
    filter,
    staleTime,
    retry,
    meta,
    queryField,
    mandatoryFields,
    onFetch,
    currentPage,
    pageSize,
    query,
    sorting,
    activeColumns,
  } = options;

  const firstFetchRef = useRef(true);

  // The first fetch waits for the effects of the mount. The table seeds its
  // filters (initialFilters, the URL), its initial sorting and its columns in
  // effects, and React Query subscribes, and fetches, in an effect of the same
  // commit, with the key of the first render: a request without any of them,
  // aborted in the browser by the one that follows but run by the server to
  // the end. On a slow list that doubled the wait (My proposals: two 12 s
  // queries at once). Rendered again after those effects, the query fetches
  // once, with all of them.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Debounce query to avoid too many requests
  const debouncedQuery = useDebouncedValue(query, 100);

  // Build fields array
  const fields = useMemo(() => {
    let result: string[] = [];
    if (filter?.field || Object.keys(activeColumns).length) {
      const customFields = filter?.field || ['uuid'];
      const activeFields = Object.values(activeColumns)
        .filter(Boolean)
        .flat() as string[];
      result = [
        ...new Set(([] as string[]).concat(customFields, activeFields)),
      ];
    }
    if (mandatoryFields) {
      result = [...new Set([...result, ...mandatoryFields])];
    }
    return result;
  }, [filter?.field, activeColumns, mandatoryFields]);

  const requestParams = useMemo(() => {
    const { field: _field, ...params } = filter ?? {};
    if (queryField && debouncedQuery !== '') {
      params[queryField] = debouncedQuery;
    }
    return params;
  }, [filter, queryField, debouncedQuery]);

  // Build request
  const buildRequest = useCallback(
    (signal: AbortSignal): TableRequest => {
      const request: TableRequest = {
        tableKey: table,
        currentPage,
        pageSize,
        filter: {
          ...filter,
          field: fields.length > 0 ? fields : undefined,
        },
      };

      if (queryField && debouncedQuery !== '') {
        request.filter[queryField] = debouncedQuery;
      }

      if (sorting && sorting.field) {
        request.filter.o = orderByFilter(sorting);
      }

      request.options = { signal };
      if (staleTime) {
        request.options.staleTime = staleTime;
      }

      return request;
    },
    [
      table,
      currentPage,
      pageSize,
      filter,
      fields,
      queryField,
      debouncedQuery,
      sorting,
      staleTime,
    ],
  );

  // Query key includes all parameters that affect the request
  const queryKey = useMemo(
    () => [
      'table',
      table,
      currentPage,
      pageSize,
      debouncedQuery,
      sorting?.field,
      sorting?.mode,
      filter,
      fields,
    ],
    [
      table,
      currentPage,
      pageSize,
      debouncedQuery,
      sorting?.field,
      sorting?.mode,
      filter,
      fields,
    ],
  );

  // The key of the latest render, and the key the query has taken (in an
  // effect of its commit), for refetch below.
  const renderedKeyRef = useRef('');
  renderedKeyRef.current = hashKey(queryKey);
  const takenKeyRef = useRef<string | null>(null);

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch: rqRefetch,
  } = useQuery<any, any, TableQueryData<RowType>>({
    queryKey,
    queryFn: async ({ signal }) => {
      const request = buildRequest(signal);
      try {
        const response = await fetchData(request);
        return {
          resultCount: response.resultCount ?? response.rows.length,
          resultCountCapped: response.resultCountCapped ?? false,
          rows: response.rows,
        };
      } catch (err) {
        // Handle "Invalid page" error by returning empty result with flag
        // This prevents the global 404 handler from redirecting
        // SDK throws error body directly: { detail: "Invalid page." }
        // Axios-style errors have: error.response.data.detail
        const detail =
          (err as any)?.detail || (err as any)?.response?.data?.detail;
        if (detail === 'Invalid page.') {
          return {
            resultCount: 0,
            rows: [],
            invalidPage: true,
          };
        }
        throw err;
      }
    },
    // While the next page, sort or search loads, keep showing this table's
    // last rows under the loading mask rather than an empty table.
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === table ? previousData : undefined,
    staleTime,
    enabled: mounted,
    ...(retry !== undefined && { retry }),
    ...(meta && { meta }),
  });

  // Call onFetch callback when data changes
  useEffect(() => {
    if (data && onFetch) {
      onFetch(data.rows, data.resultCount, firstFetchRef.current);
      firstFetchRef.current = false;
    }
  }, [data, onFetch]);

  useEffect(() => {
    takenKeyRef.current = mounted ? renderedKeyRef.current : null;
  });

  // An explicit fetch reloads the rows the table shows, afresh: a caller's
  // after a change of its own (a row action's refetch) must not get rows
  // fetched before it. One made while the key changes (BaseTable's, in the
  // effects of a page, sort, filter or column change, which run before the
  // query takes the new key) does nothing: the query fetches the new key
  // itself, with the table's fetchData of now. The observer's refetch there
  // fetched the key it still held, the previous filter, and a page or filter
  // change went to the server twice. A search is the exception: the key
  // takes the search once it settles, so BaseTable's fetch on typing still
  // reloads the key held, and the settled search fetches again, as before.
  const refetch = useCallback(() => {
    if (takenKeyRef.current !== renderedKeyRef.current) return;
    rqRefetch();
  }, [rqRefetch]);

  return {
    data,
    // Loading from the first render, as before the wait: no empty-state
    // flash in the frame before the first fetch.
    isLoading: isLoading || (!mounted && !data),
    isFetching,
    error: error as Error | null,
    refetch,
    requestParams,
  };
}
