import { useSyncExternalStore } from 'react';

/**
 * A History API router for this app's two levels: `projects/<uuid>/` picks
 * the project, the segment after it the section. The same small router as
 * apps/provider-calls (no router dependency in the workspace yet); swap it for
 * react-router when the sections load data per route or nest further.
 */
export type SectionKey = 'overview' | 'vms' | 'k8s' | 'storage' | 'usage';

const SECTION_SEGMENTS: Record<SectionKey, string> = {
  overview: '',
  vms: 'vms/',
  k8s: 'kubernetes/',
  storage: 'storage/',
  usage: 'usage/',
};

const SEGMENT_SECTIONS: Record<string, SectionKey> = {
  vms: 'vms',
  kubernetes: 'k8s',
  storage: 'storage',
  usage: 'usage',
};

const BASE = import.meta.env.BASE_URL; // '/' standalone, '/my-infrastructure/' under the portal
const NAVIGATE_EVENT = 'my-infrastructure:navigate';

export interface Route {
  /** `organizations/<uuid>/`: the organization's overview, across its
   * projects. */
  customerUuid?: string;
  /** Undefined on the app's root and an organization's overview. */
  projectUuid?: string;
  section: SectionKey;
  /** `vms/<uuid>/`: one VM (its OpenStack instance uuid). */
  vmUuid?: string;
  /** `vms/<uuid>/<tab>/`: the VM page's tab; none for its overview. */
  vmTab?: string;
  /** `vms/requested/<uuid>/`: a VM asked for and not built yet (its
   * marketplace resource uuid). */
  requestedUuid?: string;
  /** `vms/new/`: the form for a new VM. */
  creating?: boolean;
  /** `storage/<uuid>/`: one object storage resource's buckets (its
   * marketplace resource uuid). */
  storageUuid?: string;
}

/** The route a path under the app's base names (`projects/<uuid>/vms/`). */
export const parsePath = (path: string): Route => {
  const [first, projectUuid, section, item, requested] = path
    .split('/')
    .filter(Boolean);
  if (first === 'organizations' && projectUuid) {
    // The second segment is the organisation's uuid here.
    return { section: 'overview', customerUuid: projectUuid };
  }
  if (first !== 'projects' || !projectUuid) {
    return { section: 'overview' };
  }
  const route: Route = {
    projectUuid,
    section: SEGMENT_SECTIONS[section] ?? 'overview',
  };
  if (route.section === 'vms' && item === 'new') {
    route.creating = true;
  } else if (route.section === 'vms' && item === 'requested' && requested) {
    route.requestedUuid = requested;
  } else if (route.section === 'vms' && item) {
    route.vmUuid = item;
    // The segment after the VM names its page's tab.
    if (requested) route.vmTab = requested;
  } else if (route.section === 'storage' && item) {
    route.storageUuid = item;
  }
  return route;
};

const parse = (): Route =>
  parsePath(
    window.location.pathname.startsWith(BASE)
      ? window.location.pathname.slice(BASE.length)
      : '',
  );

let current = parse();
const listeners = new Set<() => void>();

const refresh = () => {
  current = parse();
  listeners.forEach((listener) => listener());
};

window.addEventListener('popstate', refresh);
window.addEventListener(NAVIGATE_EVENT, refresh);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useRoute = () => useSyncExternalStore(subscribe, () => current);

/** An organisation's overview, across its projects. */
export const organizationHref = (customerUuid: string) =>
  `${BASE}organizations/${customerUuid}/`;

export const sectionHref = (projectUuid: string, section: SectionKey) =>
  `${BASE}projects/${projectUuid}/${SECTION_SEGMENTS[section]}`;

/** One VM's page, on `tab` (its overview without one). */
export const vmHref = (projectUuid: string, vmUuid: string, tab?: string) =>
  `${sectionHref(projectUuid, 'vms')}${vmUuid}/${tab ? `${tab}/` : ''}`;

/** One object storage resource's buckets. */
export const storageHref = (projectUuid: string, resourceUuid: string) =>
  `${sectionHref(projectUuid, 'storage')}${resourceUuid}/`;

export const newVmHref = (projectUuid: string) =>
  `${sectionHref(projectUuid, 'vms')}new/`;

export const requestedVmHref = (projectUuid: string, resourceUuid: string) =>
  `${sectionHref(projectUuid, 'vms')}requested/${resourceUuid}/`;

/** Whether `href` is one of this app's pages, rather than the portal's. */
export const isAppHref = (href: string) => {
  const url = new URL(href, window.location.href);
  return url.origin === window.location.origin && url.pathname.startsWith(BASE);
};

export const navigate = (href: string) => {
  window.history.pushState(null, '', href);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
};

/** Same as navigate, without a history entry: for correcting the URL. */
export const replace = (href: string) => {
  window.history.replaceState(null, '', href);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
};

interface MouseEventLike {
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  button: number;
}

/** Click handler for an in-app `<a href>`: client-side unless modified. */
export const onLinkClick =
  (href: string) => (event: { preventDefault(): void } & MouseEventLike) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button > 0) {
      return;
    }
    event.preventDefault();
    navigate(href);
  };
