import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, RenderOptions } from '@testing-library/react';
import { ReactElement, ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createTablesStore } from 'waldur-table';

/** A store for the tables, for tests that render inside their own Provider. */
export const testStore = createTablesStore();

/** A query client for tests: no retries, nothing collected mid-test. */
const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
        staleTime: 0,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });

/**
 * Renders inside what the app's entry provides: a query client and the
 * tables' store, as the portal's renderWithProviders does there.
 */
export const renderWithProviders = (
  ui: ReactElement,
  {
    queryClient,
    ...options
  }: RenderOptions & { queryClient?: QueryClient } = {},
) => {
  const client = queryClient ?? createTestQueryClient();
  const store = createTablesStore();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <Provider store={store}>{children}</Provider>
    </QueryClientProvider>
  );
  return {
    ...render(ui, { wrapper: Wrapper, ...options }),
    queryClient: client,
  };
};
