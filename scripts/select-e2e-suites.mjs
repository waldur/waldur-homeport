#!/usr/bin/env node
// Names the E2E areas a merge request can affect, as E2E_SUITES for the
// "Trigger integration tests" bridge (waldur/waldur-homeport#515). The
// waldur-integration-testing pipeline cannot see this repository's diff, so
// the choice is made here; there each job runs only when one of its areas
// (its E2E_AREA) or "all" is named. Prints one dotenv line.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Screens that only one family of suites drives. A change confined to them
// runs those suites; the names are integration-testing's areas. A micro-app
// (apps/*) is listed under the area whose suites open it; one listed nowhere
// is driven by no suite.
export const AREAS = {
  openstack: ['src/openstack/'],
  vmware: ['src/vmware/'],
  matrix: ['src/matrix/'],
  // The Expert workspace and the Provider call desk have smoke tests among the
  // call suites.
  calls: [
    'src/proposals/',
    'src/reviewer/',
    'apps/applicant-workspace/',
    'apps/expert-workspace/',
    'apps/provider-calls/',
  ],
  // The reporting screens: of all the suites, only the read-only one opens
  // them (waldur/waldur-mastermind#1653). Their pages load lazily from
  // routes.ts; the files in SHARED below are loaded on every page.
  reporting: ['src/reporting/'],
};

// Files inside an area's folders that the rest of the portal imports, so a
// change to one can affect any suite. For src/reporting/ a test
// (src/selectE2eSuites.test.ts) fails when code outside it imports a file
// there that is not listed here, or a listed file imports one that is not.
export const SHARED = [
  // The router and the sidebar's Reporting menu, on every page.
  'src/reporting/routes.ts',
  'src/reporting/access.ts',
  'src/reporting/screens.ts',
  // Arrow billing and the support assistant's dashboard.
  'src/reporting/usage-monitoring/utils.ts',
  'src/reporting/orders/OrdersFilter.tsx',
  'src/reporting/orders/dateRangePresets.ts',
];

// Outside src/, these change the image every suite runs on.
const IMAGE_FILES = [
  'locales/',
  'docker/',
  'Dockerfile',
  'index.html',
  'package.json',
  'yarn.lock',
  'vite.config.ts',
  'vite-plugin-react-displayname.js',
  'tsconfig.json',
  'typings.d.ts',
  'generate-filters.cjs',
  'generate-filters-config.yaml',
];

// Every E2E browser context pins locale en-US, and each catalog is its own
// lazily imported chunk (packages/i18n-runtime/src/loadSharedLocale.ts), so a
// change to any other language's catalog cannot alter what a suite sees.
const UNTESTED_LOCALE = /^locales\/(?!en(-[A-Z]{2})?\.json$)[^/]+\.json$/;

// The shared packages' sources are built into the image and used across
// the portal, so a change to one can affect any suite. Packages without a
// src/ folder (the ESLint and Stylelint plugins) only check code.
const PACKAGE_SOURCE = /^packages\/[^/]+\/src\//;

const TEST_FILE =
  /(\.test\.tsx?|\.stories\.tsx)$|\/__snapshots__\/|^src\/test\//;

const areaOf = (file) =>
  Object.keys(AREAS).find((name) =>
    AREAS[name].some((root) => file.startsWith(root)),
  );

// "all", "none" or a space-separated list of areas.
export function selectE2eSuites(files) {
  const areas = new Set();
  for (const file of files.filter(Boolean)) {
    if (UNTESTED_LOCALE.test(file)) continue;
    if (PACKAGE_SOURCE.test(file)) {
      if (TEST_FILE.test(file)) continue;
      return 'all';
    }
    if (file.startsWith('apps/')) {
      if (TEST_FILE.test(file)) continue;
      const area = areaOf(file);
      if (area) areas.add(area);
    } else if (file.startsWith('src/')) {
      if (TEST_FILE.test(file)) continue;
      if (SHARED.includes(file)) return 'all';
      const area = areaOf(file);
      if (!area) return 'all';
      areas.add(area);
    } else if (IMAGE_FILES.some((prefix) => file.startsWith(prefix))) {
      return 'all';
    }
  }
  return [...areas].sort().join(' ') || 'none';
}

function changedFiles(base) {
  const diff = () =>
    // --no-renames lists a moved file under its old path too: moving a
    // shared file into src/reporting/ must still count where it came from.
    execFileSync('git', ['diff', '--name-only', '--no-renames', base, 'HEAD'], {
      encoding: 'utf8',
    });
  try {
    return diff();
  } catch {
    // A shallow clone may not hold the merge base; fetch just that commit.
    execFileSync('git', ['fetch', '--quiet', '--depth=1', 'origin', base]);
    return diff();
  }
}

// Every pipeline that is not a merge request -- develop, a tag -- is where the
// whole suite is the safety net, and so is a diff that cannot be read.
export function suitesForPipeline(env, readChanges = changedFiles) {
  const base = env.CI_MERGE_REQUEST_DIFF_BASE_SHA;
  if (!base) return 'all';
  try {
    return selectE2eSuites(readChanges(base).split('\n'));
  } catch (error) {
    console.error(`select-e2e-suites: ${error.message}; running every suite`);
    return 'all';
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`E2E_SUITES=${suitesForPipeline(process.env)}`);
}
