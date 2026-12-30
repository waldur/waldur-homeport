import {
  ComponentType,
  FC,
  lazy,
  LazyExoticComponent,
  Suspense,
  useState,
} from 'react';
import { ErrorBoundary, FallbackRender } from 'waldur-telemetry';
import { LoadingSpinner } from 'waldur-ui';

import { renderErrorFallback } from './ShellErrorBoundary';

type LazyLoader<T> = LazyExoticComponent<ComponentType<T>> & {
  /** Load the chunk ahead of the first mount, so that mount needs no spinner. */
  preload(): Promise<unknown>;
};

interface LazyComponentLook {
  /** Shown until the chunk arrives. */
  Spinner: ComponentType;
  /** Shown for a chunk that failed to load, or a crash below it. */
  ErrorFallback: FallbackRender;
  /** Told of each download, as the portal's route loading bar is. */
  track?: <R>(download: Promise<R>) => Promise<R>;
}

/**
 * Makes a frontend's `lazyComponent`, with its own spinner and error.
 *
 * The React.lazy handle is created once, when the component is declared, not
 * per mount: a router mounts a new instance each time a page is entered, and
 * a fresh lazy handle always suspends at least once, so every visit would
 * show the spinner (and React holds a committed fallback for ~300 ms) even
 * with the chunk long loaded. With one handle, later visits render
 * synchronously.
 *
 * A chunk that fails to load (a deploy replaced it, the network dropped)
 * shows the error, and the handle is replaced so the next mount tries again.
 */
export const createLazyComponent =
  ({
    Spinner,
    ErrorFallback,
    track = (download) => download,
  }: LazyComponentLook) =>
  <T = any,>(
    loader: () => Promise<{ default: ComponentType<T> }>,
  ): LazyLoader<T> => {
    // The component once its chunk has loaded, through the handle or through
    // preload(). A mount after that renders it directly, so a preloaded page
    // needs no spinner even on its first visit.
    let Loaded: ComponentType<T> | undefined;
    const load = () =>
      loader().then((module) => {
        Loaded = module.default;
        return module;
      });
    const createLazy = () =>
      lazy(() =>
        track(load()).catch((error) => {
          Lazy = createLazy();
          const Failed = () => (
            <>{ErrorFallback({ error } as Parameters<FallbackRender>[0])}</>
          );
          return { default: Failed as ComponentType<T> };
        }),
      );
    let Lazy = createLazy();

    const LazyLoader: FC<any> = (props) => {
      // Which of the two it renders is decided once, as it mounts. Switching
      // to `Loaded` when the chunk arrived changed the tree's shape under the
      // loader, and React remounted everything below it -- for the layout's
      // loader, the whole page, which lost what had been done on it meanwhile
      // and fetched everything again. A lazy component that has resolved
      // renders at once, so staying on it costs nothing.
      const [LoadedAtMount] = useState<ComponentType<any> | undefined>(
        () => Loaded,
      );
      const LazyNow = Lazy as ComponentType<any>;
      return (
        <ErrorBoundary fallback={ErrorFallback}>
          {LoadedAtMount ? (
            <LoadedAtMount {...props} />
          ) : (
            <Suspense fallback={<Spinner />}>
              <LazyNow {...props} />
            </Suspense>
          )}
        </ErrorBoundary>
      );
    };
    return Object.assign(LazyLoader, {
      preload: () => load().catch(() => undefined),
    }) as unknown as LazyLoader<T>;
  };

/** A micro-app's page or dialog, code-split. */
export const lazyComponent = createLazyComponent({
  Spinner: LoadingSpinner,
  ErrorFallback: renderErrorFallback,
});
