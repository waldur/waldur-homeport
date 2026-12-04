import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { bootstrapMicroApp } from 'waldur-shell';
import { createTablesStore } from 'waldur-table';

import { App } from './App';
import { portalPageUrl } from './links';
import './tailwind.css';
import 'waldur-design-tokens/fonts.css';

bootstrapMicroApp({
  // Every page needs a signed-in user: someone signed out goes to sign-in.
  requireSession: true,
  // Back to the same page after logging in, not the portal's front page.
  onSessionExpired: () => {
    const next = encodeURIComponent(window.location.href);
    window.location.href = portalPageUrl(`/login/?next=${next}`);
  },
});

const queryClient: QueryClient = new QueryClient({
  // A change made here (an infosystem created from a quote) shows in the
  // tables, which keep their pages under 'table'.
  mutationCache: new MutationCache({
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['table'] });
    },
  }),
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 30_000 },
  },
});

// The tables keep their page, sorting and filters in a Redux store; this app
// has no other use for one.
const tablesStore = createTablesStore();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider store={tablesStore}>
        <App />
      </Provider>
    </QueryClientProvider>
  </React.StrictMode>,
);
