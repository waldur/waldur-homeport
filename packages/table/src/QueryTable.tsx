import { UseQueryResult } from '@tanstack/react-query';
import { FC, useCallback, useRef } from 'react';

import Table from './BaseTable';
import { Column, TableProps } from './types';
import { useRowsTable } from './useRowsTable';

/** The parts of a react-query result a table reads. */
export type RowsQuery<T> = Pick<
  UseQueryResult<unknown>,
  'isLoading' | 'isError' | 'error' | 'refetch' | 'dataUpdatedAt'
> & { data?: T[] };

/** The same query showing `data` instead: a slice, or a reshaping of it. */
export const withRows = <T,>(
  query: Pick<
    UseQueryResult<unknown>,
    'isLoading' | 'isError' | 'error' | 'refetch' | 'dataUpdatedAt'
  >,
  data: T[] | undefined,
): RowsQuery<T> => ({
  isLoading: query.isLoading,
  isError: query.isError,
  error: query.error,
  refetch: query.refetch,
  dataUpdatedAt: query.dataUpdatedAt,
  data,
});

/**
 * For pages that build their columns on every render, so that the titles
 * follow the language once its dictionary loads. The table mounts a column's
 * `render` as a component, and a new function each render would remount
 * every cell, dropping a row action's pending state. So each column keeps
 * one component, which draws with the latest `render`.
 */
export const useStableColumns = <T,>(columns: Column<T>[]): Column<T>[] => {
  // Keyed by the column's id, so a column that appears, disappears or moves
  // keeps its own renderer instead of taking over another's cells.
  const keyOf = (column: Column<T>, index: number) => column.id ?? `#${index}`;
  const latest = useRef(new Map<string, Column<T>>());
  latest.current = new Map(
    columns.map((column, index) => [keyOf(column, index), column]),
  );
  const renderers = useRef(new Map<string, FC<{ row: T }>>());
  return columns.map((column, index) => {
    const key = keyOf(column, index);
    if (!renderers.current.has(key)) {
      renderers.current.set(key, (props) =>
        (latest.current.get(key)?.render as FC<{ row: T }>)(props),
      );
    }
    return { ...column, render: renderers.current.get(key) };
  });
};

// Sorting is the server's: a column's `orderField` names an endpoint
// ordering, which rows held in memory cannot follow.
const withoutSorting = <T,>(column: Column<T>): Column<T> => ({
  ...column,
  orderField: undefined,
});

// One array for "no rows yet", so the table does not start over every render.
const NO_ROWS = [];

/**
 * For a list whose endpoint is not paginated, whose rows are reshaped on the
 * page, or a preview of a few; a paginated list fetches its own pages
 * (`useTable` with `createFetcher`).
 *
 * The table over a list one react-query query fetched whole: the table pages the
 * rows in the browser and draws every state itself (its spinner while the
 * query loads, its error view, its empty state with `emptyMessage`).
 * Refresh, in the title bar and in the empty state, runs the query again.
 * Takes the table's own props: `title`, `footer`, `rowKey`, `hasPagination`
 * (false for a preview of a few rows, with `minHeight="auto"` so it ends at its last row), …
 */
export function QueryTable<T>({
  table,
  query,
  columns,
  title,
  ...rest
}: {
  /** The table's name in the tables store: one per list on screen. */
  table: string;
  query: RowsQuery<T>;
  columns: Column<T>[];
} & Pick<
  TableProps<T>,
  | 'title'
  | 'footer'
  | 'rowKey'
  | 'hasPagination'
  | 'emptyMessage'
  | 'minHeight'
  | 'nav'
  | 'rowActions'
  | 'tableActions'
  | 'cardBordered'
  | 'fullWidth'
  | 'expandableRow'
  | 'isRowExpandable'
  | 'bodyClassName'
  | 'expandableRowClassName'
>) {
  const tableProps = useRowsTable<T>(
    table,
    query.data ?? NO_ROWS,
    query.dataUpdatedAt,
  );
  // One function for the table's whole life: the table fetches again when
  // `fetch` changes, and a refetch renders this again, so a new function
  // each render would refetch the list without end.
  const refetchRef = useRef(query.refetch);
  refetchRef.current = query.refetch;
  const fetch = useCallback(() => {
    refetchRef.current();
  }, []);
  return (
    <Table
      {...tableProps}
      columns={useStableColumns(columns).map(withoutSorting)}
      loading={query.isLoading || tableProps.loading}
      error={query.isError ? query.error : tableProps.error}
      fetch={fetch}
      title={title}
      // The bar holds the title and Refresh; a list under a page header
      // that already names it has neither.
      hasActionBar={Boolean(title)}
      {...rest}
    />
  );
}
