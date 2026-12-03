import { createAppRouter } from 'waldur-shell';

/**
 * A History API router for this app's two levels: `projects/<uuid>/` picks
 * the project, the segment after it the section. The same small router as
 * every micro-app (waldur-shell's createAppRouter).
 */
export type SectionKey = 'overview' | 'models' | 'keys' | 'usage' | 'add';

const SECTION_SEGMENTS: Record<SectionKey, string> = {
  overview: '',
  models: 'models/',
  keys: 'keys/',
  usage: 'usage/',
  add: 'add/',
};

const SEGMENT_SECTIONS: Record<string, SectionKey> = {
  models: 'models',
  keys: 'keys',
  usage: 'usage',
  add: 'add',
};

export interface Route {
  /** Undefined on the app's root: the first project is shown. */
  projectUuid?: string;
  section: SectionKey;
}

/** The route a path under the app's base names (`projects/<uuid>/keys/`). */
export const parsePath = (path: string): Route => {
  const [first, projectUuid, section] = path.split('/').filter(Boolean);
  if (first !== 'projects' || !projectUuid) {
    return { section: 'overview' };
  }
  return { projectUuid, section: SEGMENT_SECTIONS[section] ?? 'overview' };
};

const router = createAppRouter<Route>({
  appName: 'ai-inference',
  parse: (path) => parsePath(path),
});

export const { useRoute, navigate, replace, renderLink } = router;

export const sectionHref = (projectUuid: string, section: SectionKey) =>
  `${router.base}projects/${projectUuid}/${SECTION_SEGMENTS[section]}`;
