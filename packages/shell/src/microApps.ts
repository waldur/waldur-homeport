import { useEffect, useState } from 'react';
// waldur-js-client is deliberately absent from this package's package.json —
// see the comment on the same import in packages/api-client/src/requestHelpers.ts.
import { ExternalLink, externalLinksList } from 'waldur-js-client';

import type { MicroAppSettingDeclaration } from './microAppConfig';

/**
 * The micro-apps registry: what scripts/micro-apps-registry.mjs writes to
 * micro-apps.json from each app's package.json `waldur` block. The image
 * lists the apps it holds; the dev server lists every apps/* member.
 */
export interface MicroAppEntry {
  /** The app's directory under apps/, and its path under the portal. */
  name: string;
  title: string;
  description: string;
  /** One of `APP_ICONS`' names, from the app's `waldur.icon`; empty or
   * unknown for none. */
  icon?: string;
  visibleTo: {
    /** Feature flags ("section.key") that must all be on. */
    features: string[];
    /** Feature flags of which at least one must be on, besides `features`:
     * an app made of modules, each behind its own flag. Empty, or absent in
     * a registry written before it existed, for no such condition. */
    anyFeatures?: string[];
    /** Role names (e.g. "OFFERING.MANAGER") of which the user holds one;
     * empty, with no positions either, for every signed-in user. Staff and
     * support pass. */
    roles: string[];
    /** Kinds of expert position on a call (/users/me/ call_positions, e.g.
     * "evaluator_role") of which the user holds one: an app is offered for a
     * role or a position. Absent in a registry written before they existed. */
    positions?: string[];
    /** Staff and support only. */
    staffOnly: boolean;
  };
  /** What the operator may set for the app (see microAppConfig.ts). */
  settings?: MicroAppSettingDeclaration[];
}

/** The feature flag that lists micro-apps at all. */
export const MICRO_APPS_FEATURE = 'user.show_micro_apps';

/** The feature flag that shows users the notifications sent to them. */
export const NOTIFICATION_INBOX_FEATURE = 'user.show_notification_inbox';

/** Runtime feature flags as the backend sends them: section → key → on. */
export type FeatureFlags = Record<string, Record<string, boolean>> | undefined;

export const isFeatureOn = (features: FeatureFlags, feature: string) => {
  const [section, key] = feature.split('.');
  return Boolean(features?.[section]?.[key]);
};

/**
 * The operator's setting for each micro-app that has one, as /users/me/
 * answers it for the viewer: on or off. An app that is absent has no setting
 * and follows the user.show_micro_apps feature.
 */
export type MicroAppSettings = Record<string, boolean> | undefined;

export interface ShortcutsViewer {
  isStaff: boolean;
  isSupport?: boolean;
  /** The names of the roles the viewer holds now. */
  roleNames: string[];
  /** The kinds of expert position the viewer holds on calls not archived,
   * from /users/me/ call_positions. */
  positions?: string[];
  /** The operator's settings for the viewer, from /users/me/ micro_apps. */
  microApps?: MicroAppSettings;
}

/**
 * Whether the viewer may open the micro-app `name` at its address. The
 * operator's setting decides; an app without one is open while the
 * user.show_micro_apps feature is on, and to staff and support always, so they
 * can try an app out before offering it. Every image holds every app, so this
 * is what keeps an app nobody turned on from being opened by its URL. The
 * backend still decides what the user may do in it.
 */
export const isMicroAppOffered = (
  name: string | undefined,
  viewer: Pick<ShortcutsViewer, 'isStaff' | 'isSupport' | 'microApps'>,
  features: FeatureFlags,
): boolean => {
  if (!name) return true;
  const setting = viewer.microApps?.[name];
  if (setting !== undefined) return setting;
  return (
    isFeatureOn(features, MICRO_APPS_FEATURE) ||
    viewer.isStaff ||
    Boolean(viewer.isSupport)
  );
};

/**
 * The flags the backend sends everyone, with the user's own values of the
 * user-scoped flags (/users/me/ features) laid over them.
 */
export const mergeFeatureFlags = (
  base: FeatureFlags,
  overlay: Record<string, Record<string, boolean>> | undefined,
): FeatureFlags => {
  if (!overlay) return base;
  const merged: Record<string, Record<string, boolean>> = { ...base };
  for (const [section, values] of Object.entries(overlay)) {
    merged[section] = { ...merged[section], ...values };
  }
  return merged;
};

/**
 * Whether every feature `app` needs (its `visibleTo.features`) is on, and
 * one of its `visibleTo.anyFeatures` if it lists any.
 */
export const hasMicroAppFeatures = (
  app: MicroAppEntry,
  features: FeatureFlags,
): boolean =>
  app.visibleTo.features.every((feature) => isFeatureOn(features, feature)) &&
  (!app.visibleTo.anyFeatures?.length ||
    app.visibleTo.anyFeatures.some((feature) =>
      isFeatureOn(features, feature),
    ));

/** Whether `viewer` is shown `app` in the quick shortcuts menu. */
export const isMicroAppVisible = (
  app: MicroAppEntry,
  viewer: ShortcutsViewer,
  features: FeatureFlags,
): boolean => {
  const setting = viewer.microApps?.[app.name];
  // An operator's setting decides; without one the global flag does.
  if (setting === false) return false;
  if (setting === undefined && !isFeatureOn(features, MICRO_APPS_FEATURE)) {
    return false;
  }
  if (!hasMicroAppFeatures(app, features)) {
    return false;
  }
  const privileged = viewer.isStaff || Boolean(viewer.isSupport);
  if (app.visibleTo.staffOnly) return privileged;
  const positions = app.visibleTo.positions ?? [];
  if (privileged) return true;
  if (app.visibleTo.roles.length === 0 && positions.length === 0) return true;
  // A role or a position: most of a call's experts hold no role a role
  // check would find (a rapporteur, a panel chair).
  return (
    app.visibleTo.roles.some((role) => viewer.roleNames.includes(role)) ||
    positions.some((position) => viewer.positions?.includes(position))
  );
};

/**
 * The portal's base path: the root app's own, or, from inside a micro-app
 * served at <portal>/<name>/, the path above it.
 */
export const portalBase = (baseUrl: string, currentApp?: string) =>
  currentApp && baseUrl.endsWith(`/${currentApp}/`)
    ? baseUrl.slice(0, -currentApp.length - 1)
    : baseUrl;

let registry: Promise<MicroAppEntry[]> | undefined;

/**
 * The registry, fetched once per page. Any failure (no file: a standalone
 * micro-app dev server; nginx's SPA fallback answering with index.html)
 * lists no apps rather than breaking the menu.
 */
export const fetchMicroApps = (base: string): Promise<MicroAppEntry[]> => {
  if (registry) return registry;
  const request: Promise<MicroAppEntry[]> = fetch(`${base}micro-apps.json`, {
    headers: { Accept: 'application/json' },
  })
    .then((response) => {
      if (
        !response.ok ||
        !response.headers.get('content-type')?.includes('application/json')
      ) {
        throw new Error('No micro-apps registry');
      }
      return response.json();
    })
    .then((data) => (Array.isArray(data?.apps) ? data.apps : []))
    .catch(() => {
      // Not kept: the next menu to mount asks again, so a blip on first
      // load, or an old pod answering mid-deploy, does not hide the apps
      // until a full reload.
      if (registry === request) registry = undefined;
      return [];
    });
  registry = request;
  return request;
};

/** Forgets the fetched registry, so the next fetch asks again. For tests. */
export const resetMicroAppsRegistry = () => {
  registry = undefined;
};

/** The deployment's micro-apps, fetched once; empty until they arrive. */
export const useMicroApps = (base: string) => {
  const [apps, setApps] = useState<MicroAppEntry[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchMicroApps(base).then((list) => {
      if (!cancelled) setApps(list);
    });
    return () => {
      cancelled = true;
    };
  }, [base]);
  return apps;
};

/**
 * The registry's entry for the app `name`, and whether the registry has
 * answered: an app opened by its address waits for it, as for the user, so
 * that its pages do not render for a user its features are off for. Without
 * a registry (a standalone dev server) the entry stays undefined.
 */
export const useMicroAppEntry = (base: string, name: string | undefined) => {
  const [state, setState] = useState<{
    loaded: boolean;
    entry?: MicroAppEntry;
  }>({ loaded: !name });
  useEffect(() => {
    if (!name) return;
    let cancelled = false;
    fetchMicroApps(base).then((list) => {
      if (!cancelled) {
        setState({
          loaded: true,
          entry: list.find((app) => app.name === name),
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [base, name]);
  return state;
};

/**
 * The staff-managed quick links, for an app that does not hold them in its
 * own cache: the portal passes its react-query copy instead, which its
 * Administration → Quick shortcuts page refreshes.
 */
export const useExternalLinks = (enabled: boolean) => {
  const [links, setLinks] = useState<ExternalLink[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    externalLinksList({ query: { page_size: 50 } })
      .then((response) => {
        if (!cancelled) setLinks(response.data ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return links;
};
