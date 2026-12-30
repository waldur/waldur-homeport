import { createElement, MouseEvent } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { createAppRouter, useAppUrlTab } from 'waldur-shell';

import { confirmDiscard, hasUnsavedChanges } from './unsavedChanges';

type Page =
  | { page: 'application' }
  | { page: 'project-details' }
  | { page: 'steps' }
  | { page: 'step'; stepUuid: string }
  | { page: 'workflow-steps' }
  | { page: 'evaluator-roles' }
  | { page: 'schedule' }
  | { page: 'notifications' }
  | { page: 'call-template' }
  | { page: 'checks' }
  | { page: 'templates' }
  | { page: 'template'; templateUuid: string };

type Route = Page & {
  /** The chosen call, from `?call=`. */
  callUuid?: string;
  /** The question a form opens on, from `?question=`. */
  questionUuid?: string;
  /** The step the notifications open on, from `?step=`: its key. */
  stepKey?: string;
};

// The API writes uuids without dashes; a pasted one may have them.
const normalizeUuid = (uuid: string | null | undefined) =>
  uuid?.replace(/-/g, '').toLowerCase() || undefined;

const parsePage = (path: string): Page => {
  const [first, second] = path.split('/').filter(Boolean);
  if (first === 'project-details') {
    return { page: 'project-details' };
  }
  if (first === 'checks') {
    return { page: 'checks' };
  }
  if (first === 'workflow' && second === 'steps') {
    return { page: 'workflow-steps' };
  }
  if (first === 'workflow' && second === 'evaluator-roles') {
    return { page: 'evaluator-roles' };
  }
  if (first === 'workflow' && second === 'schedule') {
    return { page: 'schedule' };
  }
  if (first === 'workflow' && second === 'notifications') {
    return { page: 'notifications' };
  }
  if (first === 'workflow' && second === 'template') {
    return { page: 'call-template' };
  }
  if (first === 'templates') {
    const templateUuid = normalizeUuid(second);
    return templateUuid
      ? { page: 'template', templateUuid }
      : { page: 'templates' };
  }
  if (first !== 'steps') {
    return { page: 'application' };
  }
  const stepUuid = normalizeUuid(second);
  return stepUuid ? { page: 'step', stepUuid } : { page: 'steps' };
};

const router = createAppRouter<Route>({
  appName: 'call-designer',
  parse: (path, params) => ({
    ...parsePage(path),
    callUuid: normalizeUuid(params.get('call')),
    questionUuid: normalizeUuid(params.get('question')),
    stepKey: params.get('step') || undefined,
  }),
});

export const { useRoute, replace } = router;

/** The open tab of a page, kept in `?tab=`. */
export const useUrlTab = (tabs: ReadonlyArray<{ key: string }>) =>
  useAppUrlTab(router, tabs, 'tab');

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

/** The application form page of a call, open on a question if one is given. */
export const formHref = (callUuid?: string, questionUuid?: string) =>
  router.href('', { call: callUuid, question: questionUuid });

/** Which Project details fields the call asks applicants for. */
export const projectDetailsHref = (callUuid?: string) =>
  router.href('project-details/', { call: callUuid });

/** The list of a call's workflow steps and their forms. */
export const stepsHref = (callUuid?: string) =>
  router.href('steps/', { call: callUuid });

/** The form of one of a call's workflow steps, open on a question if one is
 * given. */
export const stepFormHref = (
  callUuid: string,
  stepUuid: string,
  questionUuid?: string,
) =>
  router.href(`steps/${stepUuid}/`, { call: callUuid, question: questionUuid });

/** The call's workflow steps, as the portal's Steps & settings tab edits
 * them. */
export const workflowStepsHref = (callUuid?: string) =>
  router.href('workflow/steps/', { call: callUuid });

/** The evaluator roles the call gives on its proposals. */
export const evaluatorRolesHref = (callUuid?: string) =>
  router.href('workflow/evaluator-roles/', { call: callUuid });

/** How long the call's steps take, and each round's plan. */
export const scheduleHref = (callUuid?: string) =>
  router.href('workflow/schedule/', { call: callUuid });

/** The mail the call's steps send, open on a step's if its key is given. */
export const notificationsHref = (callUuid?: string, stepKey?: string) =>
  router.href('workflow/notifications/', { call: callUuid, step: stepKey });

/** The call template the call's workflow comes from, and what it changed. */
export const callTemplateHref = (callUuid?: string) =>
  router.href('workflow/template/', { call: callUuid });

/** What the workflow check found in the call's forms, steps and settings. */
export const checksHref = (callUuid?: string) =>
  router.href('checks/', { call: callUuid });

/**
 * The form templates, keeping the call chosen so the call's pages open on it
 * again.
 */
export const templatesHref = (callUuid?: string) =>
  router.href('templates/', { call: callUuid });

/** A form template, open on a question if one is given. */
export const templateHref = (
  templateUuid: string,
  callUuid?: string,
  questionUuid?: string,
) =>
  router.href(`templates/${templateUuid}/`, {
    call: callUuid,
    question: questionUuid,
  });

/** The app's own crumb, first in every page's trail, as in the provider call
 * desk: it opens the call's application form. */
export const appCrumb = (callUuid?: string) => ({
  key: 'app',
  text: translate('Call designer'),
  to: formHref(callUuid),
});
