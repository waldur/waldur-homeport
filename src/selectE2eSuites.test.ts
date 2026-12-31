// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  AREAS,
  SHARED,
  selectE2eSuites,
  suitesForPipeline,
} from '../scripts/select-e2e-suites.mjs';

describe('selectE2eSuites', () => {
  it.each([
    [
      ['src/openstack/openstack-instance/actions/HardRebootAction.tsx'],
      'openstack',
    ],
    [['src/vmware/VMwareVirtualMachineSummary.tsx'], 'vmware'],
    [['src/matrix/chat/RoomView.tsx'], 'matrix'],
    [['src/proposals/call-management/CallsList.tsx'], 'calls'],
    [['src/reviewer/ReviewsList.tsx'], 'calls'],
    [['apps/expert-workspace/src/pages/TasksPage.tsx'], 'calls'],
    [['apps/provider-calls/src/pages/AllocationsPage.tsx'], 'calls'],
    [['apps/applicant-workspace/src/pages/OpenCallsPage.tsx'], 'calls'],
    [
      ['apps/expert-workspace/README.md', 'src/matrix/chat/RoomView.tsx'],
      'calls matrix',
    ],
    [
      ['src/openstack/utils.ts', 'src/vmware/utils.ts', 'src/matrix/utils.ts'],
      'matrix openstack vmware',
    ],
  ])('a change confined to %j selects %s', (files, expected) => {
    expect(selectE2eSuites(files)).toBe(expected);
  });

  it.each([
    [['src/marketplace/resources/list/ResourcesList.tsx']],
    [['src/table/Table.tsx', 'src/openstack/utils.ts']],
    [['src/EventsEnums.ts']],
    [['package.json']],
    [['yarn.lock']],
    [['locales/en.json']],
    [['locales/en-GB.json']],
    [['locales/et.json', 'src/table/Table.tsx']],
    [['docker/rootfs/etc/nginx/nginx.conf']],
    [['vite.config.ts']],
    [['packages/ui/src/Button/Button.tsx']],
    [['packages/feedback/src/screenshot/capture.ts']],
  ])('a change to shared code or the image (%j) selects all', (files) => {
    expect(selectE2eSuites(files)).toBe('all');
  });

  it.each([
    [['src/openstack/openstack-instance/actions/HardRebootAction.test.tsx']],
    [['src/table/Table.stories.tsx']],
    [['src/test/harness.tsx']],
    [['src/customer/__snapshots__/Details.test.tsx.snap']],
    [['.gitlab-ci.yml', 'docs/tables.md', 'scripts/bundle-budget.mjs']],
    [['locales/et.json']],
    [['locales/et.json', 'locales/nl-BE.json']],
    [['']],
    [['packages/ui/src/Button/Button.test.tsx']],
    [['packages/ui/src/Button/Button.stories.tsx']],
    [['packages/eslint-plugin-waldur/rules/no-literal-color.js']],
    [['apps/expert-workspace/src/App.test.tsx']],
    [['apps/ai-inference/src/components.tsx']],
  ])('a change no suite exercises (%j) selects none', (files) => {
    expect(selectE2eSuites(files)).toBe('none');
  });
});

describe('suitesForPipeline', () => {
  it('runs every suite outside a merge request', () => {
    expect(suitesForPipeline({}, () => 'src/openstack/utils.ts')).toBe('all');
  });

  it('selects from the merge request diff', () => {
    const env = { CI_MERGE_REQUEST_DIFF_BASE_SHA: 'abc123' };

    expect(suitesForPipeline(env, () => 'src/openstack/utils.ts\n')).toBe(
      'openstack',
    );
  });

  it('runs every suite when the diff cannot be read', () => {
    const env = { CI_MERGE_REQUEST_DIFF_BASE_SHA: 'abc123' };
    const unreadable = () => {
      throw new Error('bad object abc123');
    };

    expect(suitesForPipeline(env, unreadable)).toBe('all');
  });
});

describe('reporting area', () => {
  // Static imports, and lazy ones (`import('...')`), as the code base writes
  // them. A lazy import from a shared file (routes.ts loading a page) is
  // loaded only on a reporting screen; one from elsewhere is not.
  const STATIC_IMPORT = /(?:from\s+|^import\s+)'([^']+)'/gm;
  const ANY_IMPORT = /(?:from\s+|^import\s+|import\s*\(\s*)'([^']+)'/gm;
  const SOURCE = /\.(tsx?|mjs|js)$/;
  const root = path.resolve(__dirname, '..');

  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        return entry.name === 'node_modules' ? [] : walk(full);
      }
      return SOURCE.test(entry.name) ? [full] : [];
    });

  // The repository-relative file an import resolves to, if it is a file.
  const resolve = (from: string, specifier: string) => {
    let base: string;
    if (specifier.startsWith('@/')) {
      base = path.join(root, 'src', specifier.slice(2));
    } else if (specifier.startsWith('.')) {
      base = path.resolve(path.dirname(from), specifier);
    } else {
      return undefined;
    }
    const candidates = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map(
      (suffix) => base + suffix,
    );
    const found = candidates.find(
      (candidate) =>
        fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
    );
    return found && path.relative(root, found).split(path.sep).join('/');
  };

  const importsOf = (file: string, pattern: RegExp) =>
    [...fs.readFileSync(file, 'utf8').matchAll(pattern)]
      .map((match) => resolve(file, match[1]))
      .filter((target): target is string => Boolean(target));

  const isTest = (file: string) =>
    /(\.test\.tsx?|\.stories\.tsx)$|\/__snapshots__\/|\/src\/test\//.test(file);

  it('is reached from elsewhere only through its shared files', () => {
    const [folder] = AREAS.reporting;
    const importers = [
      ...walk(path.join(root, 'src')),
      ...walk(path.join(root, 'packages')),
    ].filter((file) => !isTest(file));
    const reached = new Set<string>();
    for (const file of importers) {
      const relative = path.relative(root, file).split(path.sep).join('/');
      const fromShared = SHARED.includes(relative);
      if (relative.startsWith(folder) && !fromShared) continue;
      const pattern = fromShared ? STATIC_IMPORT : ANY_IMPORT;
      for (const target of importsOf(file, pattern)) {
        if (target.startsWith(folder)) reached.add(target);
      }
    }
    expect([...reached].filter((file) => !SHARED.includes(file))).toEqual([]);
  });

  it.each([
    ['src/reporting/provider/ProviderOverviewPage.tsx'],
    ['src/reporting/usage-trends/UsageTrendsPage.tsx'],
  ])('selects the reporting suite for %s', (file) => {
    expect(selectE2eSuites([file])).toBe('reporting');
  });

  it.each(SHARED.map((file) => [file]))('selects all for %s', (file) => {
    expect(selectE2eSuites([file])).toBe('all');
  });
});
