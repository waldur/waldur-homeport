import { createElement, MouseEvent } from 'react';
import { createAppRouter } from 'waldur-shell';

import { confirmDiscard, hasUnsavedChanges } from './unsavedChanges';

type Page =
  | { page: 'application' }
  | { page: 'project-details' }
  | { page: 'steps' }
  | { page: 'step'; stepUuid: string };

type Route = Page & {
  /** The chosen call, from `?call=`. */
  callUuid?: string;
};

// The API writes uuids without dashes; a pasted one may have them.
const normalizeUuid = (uuid: string | null | undefined) =>
  uuid?.replace(/-/g, '').toLowerCase() || undefined;

const parsePage = (path: string): Page => {
  const [first, second] = path.split('/').filter(Boolean);
  if (first === 'project-details') {
    return { page: 'project-details' };
  }
  if (first !== 'steps') {
    return { page: 'application' };
  }
  const stepUuid = normalizeUuid(second);
  return stepUuid ? { page: 'step', stepUuid } : { page: 'steps' };
};

const router = createAppRouter<Route>({
  appName: 'call-forms',
  parse: (path, params) => ({
    ...parsePage(path),
    callUuid: normalizeUuid(params.get('call')),
  }),
});

export const { useRoute, replace } = router;

/** Opens another page of the app, asking first about unsaved changes. */
export const leaveTo = async (href: string) => {
  if (await confirmDiscard()) {
    router.navigate(href);
  }
};

/**
 * For waldur-ui's LinkProvider: as the router's own, but a link to another
 * page of the app asks first about unsaved changes. The portal's pages are
 * plain links, which the browser's own leave warning covers.
 */
export const renderLink = (to: string) => {
  if (!router.isAppHref(to)) {
    return router.renderLink(to);
  }
  const follow = router.onLinkClick(to);
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const modified =
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button > 0;
    if (!hasUnsavedChanges() || modified || event.defaultPrevented) {
      follow(event);
      return;
    }
    event.preventDefault();
    void leaveTo(to);
  };
  return createElement('a', { href: to, onClick });
};

/** The application form page of a call. */
export const formHref = (callUuid?: string) =>
  router.href('', { call: callUuid });

/** Which Project details fields the call asks applicants for. */
export const projectDetailsHref = (callUuid?: string) =>
  router.href('project-details/', { call: callUuid });

/** The list of a call's workflow steps and their forms. */
export const stepsHref = (callUuid?: string) =>
  router.href('steps/', { call: callUuid });

/** The form of one of a call's workflow steps. */
export const stepFormHref = (callUuid: string, stepUuid: string) =>
  router.href(`steps/${stepUuid}/`, { call: callUuid });
