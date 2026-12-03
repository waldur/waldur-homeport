import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';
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

  const refetch = useCallback(() => {
    rqRefetch();
  }, [rqRefetch]);

  return {
    data,
    isLoading,
    isFetching,
    error: error as Error | null,
    refetch,
    requestParams,
  };
}
