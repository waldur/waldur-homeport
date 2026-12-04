import { useCallback, useMemo } from 'react';
import { resolveTabValue } from 'waldur-ui';

import { AppRouter } from './appRouter';

interface AppUrlTabOptions {
  /**
   * `'replace'` (default) swaps the history entry, so Back leaves the page
   * rather than stepping through tabs; `'push'` adds one per tab switch.
   */
  history?: 'replace' | 'push';
}

/** The current URL with one query parameter set, the rest kept; always
 * on this origin. */
const withSearchParam = (param: string, value: string) => {
  const url = new URL(window.location.href);
  url.searchParams.set(param, value);
  return url.href;
};

/**
 * The open tab of a `Tabs` bar in a micro-app, kept in a query param of the
 * app's URL (`?tab=…`), as the portal's `useUrlTab` keeps it in a ui-router
 * param. The URL is the only state, so Back and Forward open the tab they
 * lead to. Falls back to the first tab when the URL names none or an unknown
 * one, and when the open tab goes away (a permission, a feature flag).
 *
 * ```tsx
 * const { activeKey, handleSelect } = useAppUrlTab(router, tabs, 'tab');
 * <Tabs value={activeKey} onValueChange={handleSelect}>…</Tabs>
 * ```
 */
export const useAppUrlTab = <Route>(
  router: AppRouter<Route>,
  tabs: ReadonlyArray<{ key: string }>,
  param: string,
  { history = 'replace' }: AppUrlTabOptions = {},
) => {
  const search = router.useSearch();
  const keys = useMemo(() => tabs.map((tab) => tab.key), [tabs]);
  const urlValue = new URLSearchParams(search).get(param) ?? undefined;

  const handleSelect = useCallback(
    (key: string) => {
      if (!keys.includes(key)) {
        return;
      }
      const href = withSearchParam(param, key);
      if (history === 'push') {
        router.navigate(href);
      } else {
        router.replace(href);
      }
    },
    [router, keys, param, history],
  );

  return {
    activeKey: resolveTabValue(keys, urlValue),
    handleSelect,
    defaultActiveKey: keys[0],
  };
};
