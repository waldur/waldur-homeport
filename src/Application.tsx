import { ErrorBoundary } from '@sentry/react';
import { QueryClientProvider, useSuspenseQuery } from '@tanstack/react-query';
import { UIRouter, UIView } from '@uirouter/react';
import { FunctionComponent, Suspense } from 'react';
import { Provider } from 'react-redux';

import {
  setEvaluatorRolesHref,
  setMatrixChatCheck,
  setRoleNameSource,
} from 'waldur-proposals';
import { ReauthenticationRoot } from 'waldur-shell';
import { LinkProvider } from 'waldur-ui';

import { DemoResetOverlay } from '@/administration/demo-presets/DemoResetOverlay';
import { AnonymousThreadProvider } from '@/ai-assistant/anonymous/AnonymousThreadProvider';
import { ThreadProvider } from '@/ai-assistant/logic/ThreadProvider';
import { ThreadRuntimeProvider } from '@/ai-assistant/logic/ThreadRuntimeProvider';
import { BootSplashGate } from '@/BootSplashGate';
import { AppCopyFeedback } from '@/core/CopyFeedback';
import { renderStateLink } from '@/core/Link';
import { queryClient } from '@/core/queryClient';
import { DrawerProvider } from '@/drawer/DrawerContext';
import { DrawerRoot } from '@/drawer/DrawerRoot';
import { RestoreOpenDrawer } from '@/drawer/RestoreOpenDrawer';
import { MatrixRoot } from '@/matrix/MatrixRoot';
import { isMatrixChatEnabled } from '@/matrix/utils';
import { ModalProvider } from '@/modal/ModalContext';
import { ModalRoot } from '@/modal/ModalRoot';
import { formatRole } from '@/permissions/utils';
import { RealtimeRoot } from '@/realtime/RealtimeRoot';
import store from '@/store/store';

import { BootErrorScreen } from './BootErrorScreen';
import { bootstrapQueryOptions } from './core/bootstrap';
import { ErrorMessage } from './ErrorMessage';
import { ConfirmModalRoot } from './modal/ConfirmModalRoot';
import { RouteLoadingBar } from './navigation/RouteLoadingBar';
import { NotificationContainer } from './NotificationContainer';
import { router } from './router';
import { states } from './states';
import { ThemeProvider } from './theme/ThemeProvider';

// The workflow step settings (waldur-proposals) offer chat by the portal's
// own switches.
setMatrixChatCheck(isMatrixChatEnabled);
// Messages that name a role use the name staff gave it.
setRoleNameSource((role) => formatRole(role));
// Their evaluator role fields link to the call's Evaluator roles tab.
setEvaluatorRolesHref((callUuid) =>
  router.stateService.href('protected-call.main', {
    call_uuid: callUuid,
    tab: 'evaluator-roles',
  }),
);

states.forEach((state) => router.stateRegistry.register(state));

const ApplicationInner: FunctionComponent = () => {
  useSuspenseQuery(bootstrapQueryOptions);

  return (
    <ErrorBoundary fallback={ErrorMessage}>
      <UIRouter router={router}>
        <Provider store={store}>
          {/* A waldur-ui destination (a crumb, a StatCard link) is a state. */}
          <LinkProvider renderLink={renderStateLink}>
            <ThemeProvider>
              <AppCopyFeedback>
                {/* Drawer/Modal providers must wrap MatrixRoot: MatrixCallHost
                    (rendered inside MatrixRoot) opens the chat drawer from the
                    call widget via useDrawer, so it needs the same shared
                    DrawerProvider instance as the rest of the app. */}
                <ModalProvider>
                  <DrawerProvider>
                    <MatrixRoot>
                      <ThreadProvider>
                        <ThreadRuntimeProvider>
                          <AnonymousThreadProvider>
                            <RouteLoadingBar />
                            <RealtimeRoot />
                            <NotificationContainer />
                            <ModalRoot />
                            <ConfirmModalRoot />
                            <ReauthenticationRoot />
                            <DrawerRoot />
                            <RestoreOpenDrawer />
                            <UIView />
                            <BootSplashGate />
                            <DemoResetOverlay />
                          </AnonymousThreadProvider>
                        </ThreadRuntimeProvider>
                      </ThreadProvider>
                    </MatrixRoot>
                  </DrawerProvider>
                </ModalProvider>
              </AppCopyFeedback>
            </ThemeProvider>
          </LinkProvider>
        </Provider>
      </UIRouter>
    </ErrorBoundary>
  );
};

export const Application: FunctionComponent = () => (
  <QueryClientProvider client={queryClient}>
    <ErrorBoundary
      fallback={({ error }) => <BootErrorScreen error={error as Error} />}
    >
      {/* No fallback of its own: the boot splash from index.html stays over
          the page until BootSplashGate removes it. */}
      <Suspense fallback={null}>
        <ApplicationInner />
      </Suspense>
    </ErrorBoundary>
  </QueryClientProvider>
);
