import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { ComponentType, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { createTablesStore } from 'waldur-table';

import {
  bootstrapMicroApp,
  isRedirectingToSignIn,
  MicroAppBootstrapConfig,
  whenMicroAppBootstrapped,
  whenSessionHeaderKnown,
} from './bootstrap';
import { createPortalLinks } from './portalLinks';
import { ReauthenticationCancelled } from './reauthentication/api';

export interface MountMicroAppOptions extends MicroAppBootstrapConfig {
  /** The app's directory under apps/: its links into the portal use it. */
  appName: string;
  /** The app's root component. */
  App: ComponentType;
  /**
   * The first element of the app's query keys. A successful mutation
   * refetches those queries and the tables' own pages, which waldur-table
   * keeps under 'table'.
   */
  queryKey?: string;
  /** Where the app renders; the page's `#root` by default. */
  container?: HTMLElement;
}

/**
 * Sends the user to the portal's sign-in page, and back to the page they
 * were on afterwards rather than to the portal's front page.
 */
export const portalLoginRedirect = (appName: string) => () => {
  window.location.href = createPortalLinks(appName).login();
};

/**
 * The query client a micro-app runs on: what changes on the server is read
 * again after a mutation, a list is not refetched on every focus, and a
 * failed query is tried once more, unless the user declined to confirm it is
 * them: trying again would only ask them again.
 */
export const createMicroAppQueryClient = (queryKey?: string) => {
  const client: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: () => {
        if (queryKey) {
          client.invalidateQueries({ queryKey: [queryKey] });
        }
        client.invalidateQueries({ queryKey: ['table'] });
      },
    }),
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: (failureCount, error) =>
          !(error instanceof ReauthenticationCancelled) && failureCount < 1,
        staleTime: 30_000,
      },
    },
  });
  return client;
};

/**
 * Renders the app once more when bootstrapping has finished. The app is
 * rendered at once, behind AppShell's splash, while the user's dictionary
 * is still loading: text the app translates in its own body, such as the
 * title and sidebar labels it hands AppShell, would otherwise stay English.
 */
const RenderedAgainWhenBootstrapped = ({ App }: { App: ComponentType }) => {
  const [, setBootstrapped] = useState(false);
  useEffect(() => {
    let mounted = true;
    void whenMicroAppBootstrapped().then(() => {
      if (mounted) setBootstrapped(true);
    });
    return () => {
      mounted = false;
    };
  }, []);
  return <App />;
};

/**
 * Imported from `waldur-shell/mount`, not the package root: it brings in
 * waldur-table and react-redux, which the portal and the rest of the shell
 * have no use for when they import `waldur-shell`.
 *
 * Starts a micro-app: the shared bootstrap (session, language, theme,
 * branding), then `App` rendered inside a query client and the Redux store
 * waldur-table keeps its page, sorting and filters in, once the config
 * request has answered. Nothing is rendered when the bootstrap has sent a
 * visitor with no session to sign in. Called
 * once, at module scope of the app's `main.tsx`.
 */
export const mountMicroApp = ({
  appName,
  App,
  queryKey,
  container,
  ...config
}: MountMicroAppOptions) => {
  bootstrapMicroApp({
    onSessionExpired: portalLoginRedirect(appName),
    ...config,
  });
  const queryClient = createMicroAppQueryClient(queryKey);
  const tablesStore = createTablesStore();
  // A visitor with no session is on the way to sign in (requireSession):
  // the boot splash stays up until the page goes, and the app never mounts.
  if (isRedirectingToSignIn()) {
    return { queryClient, tablesStore };
  }
  // The app's requests carry the session only once the config has said how
  // (Token or Bearer); rendered earlier, its first requests would go out
  // without it. The boot splash covers the wait.
  void whenSessionHeaderKnown().then(() => {
    createRoot(container ?? document.getElementById('root')!).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <Provider store={tablesStore}>
            <RenderedAgainWhenBootstrapped App={App} />
          </Provider>
        </QueryClientProvider>
      </StrictMode>,
    );
  });
  return { queryClient, tablesStore };
};
