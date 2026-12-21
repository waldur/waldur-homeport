import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import { ModalProvider } from 'waldur-ui';

import { QueryTable, RowsQuery, useStableColumns } from './QueryTable';
import { createTablesStore } from './store';
import { Column } from './types';

interface Row {
  uuid: string;
  name: string;
}

const columns: Column<Row>[] = [
  { id: 'name', title: 'Name', render: ({ row }) => row.name },
];

const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, index) => ({
    uuid: `uuid-${index}`,
    name: `Row ${index + 1}`,
  }));

const makeQuery = (overrides: Partial<RowsQuery<Row>>): RowsQuery<Row> => ({
  isLoading: false,
  isError: false,
  error: null,
  refetch: vi.fn() as any,
  dataUpdatedAt: 1,
  ...overrides,
});

// What a micro-app's main.tsx and AppShell put around a page.
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    <Provider store={createTablesStore()}>
      <ModalProvider>{children}</ModalProvider>
    </Provider>
  </QueryClientProvider>
);

describe('QueryTable', () => {
  it('shows a list a page at a time', async () => {
    render(
      <QueryTable
        table="test-paged"
        query={makeQuery({ data: makeRows(12) })}
        columns={columns}
        emptyMessage="Nothing"
      />,
      { wrapper },
    );
    expect(await screen.findByText('Row 1')).toBeTruthy();
    expect(screen.getByText('Name')).toBeTruthy();
    expect(screen.getByText('Row 10')).toBeTruthy();
    expect(screen.queryByText('Row 11')).toBeNull();
  });

  it('shows a preview whole, under its title', async () => {
    render(
      <QueryTable
        table="test-preview"
        title="My tasks"
        query={makeQuery({ data: makeRows(3) })}
        columns={columns}
        hasPagination={false}
        emptyMessage="Nothing"
      />,
      { wrapper },
    );
    expect(await screen.findByText('Row 3')).toBeTruthy();
    expect(screen.getByText('My tasks')).toBeTruthy();
  });

  it('shows the empty message for a list with no rows', async () => {
    render(
      <QueryTable
        table="test-empty"
        query={makeQuery({ data: [] })}
        columns={columns}
        emptyMessage="Nothing here"
      />,
      { wrapper },
    );
    expect(await screen.findByText('Nothing here')).toBeTruthy();
  });

  it('shows no rows and no empty message while the query loads', () => {
    render(
      <QueryTable
        table="test-loading"
        query={makeQuery({ isLoading: true, data: undefined })}
        columns={columns}
        emptyMessage="Nothing here"
      />,
      { wrapper },
    );
    expect(screen.getByTestId('table-content-loading')).toBeTruthy();
    expect(screen.queryByText('Nothing here')).toBeNull();
  });

  it('shows the error view when the query failed', async () => {
    render(
      <QueryTable
        table="test-error"
        query={makeQuery({ isError: true, error: new Error('boom') })}
        columns={columns}
        emptyMessage="Nothing here"
      />,
      { wrapper },
    );
    expect(await screen.findByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText('Nothing here')).toBeNull();
  });

  it('fetches once, not on every render its own refetch causes', async () => {
    const queryFn = vi.fn(() => Promise.resolve(makeRows(2)));
    const Page = () => {
      const query = useQuery({ queryKey: ['test-refetch-loop'], queryFn });
      return (
        <QueryTable
          table="test-refetch-loop"
          query={query}
          columns={columns}
          emptyMessage="Nothing"
        />
      );
    };
    render(<Page />, { wrapper });
    expect(await screen.findByText('Row 2')).toBeTruthy();
    // A refetch updates the query, which renders the table again: were that
    // to fetch once more, the list would be fetched over and over.
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(queryFn.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('runs the query again on Refresh', async () => {
    const queryFn = vi.fn(() => Promise.resolve(makeRows(2)));
    const Page = () => {
      const query = useQuery({ queryKey: ['test-refresh'], queryFn });
      return (
        <QueryTable
          table="test-refresh"
          title="Preview"
          query={query}
          columns={columns}
          emptyMessage="Nothing"
        />
      );
    };
    render(<Page />, { wrapper });
    expect(await screen.findByText('Row 2')).toBeTruthy();
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    const calls = queryFn.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: /refresh/i }));
    await waitFor(() => expect(queryFn.mock.calls.length).toBe(calls + 1));
  });
});

describe('useStableColumns', () => {
  const column = (id: string, text: string): Column<Row> => ({
    id,
    title: id,
    render: () => text,
  });

  it('keeps a column’s renderer when another column appears before it', () => {
    const { result, rerender } = renderHook(
      ({ columns }) => useStableColumns(columns),
      { initialProps: { columns: [column('b', 'B')] } },
    );
    const before = result.current[0].render;
    rerender({ columns: [column('a', 'A'), column('b', 'B2')] });
    expect(result.current[1].render).toBe(before);
    expect(result.current[0].render).not.toBe(before);
    const Render = result.current[1].render as (props: { row: Row }) => unknown;
    expect(Render({ row: { uuid: 'u', name: 'n' } })).toBe('B2');
  });
});
