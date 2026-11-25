import { describe, expect, it } from 'vitest';

import {
  foldAnalysisRows,
  foldNames,
  getVolumeOwnerNames,
  summarizeAnalysis,
} from './summary';

const component = (name: string, role: string, extra = {}) =>
  ({
    uuid: `uuid-${name}`,
    name,
    role,
    kind: 'bound',
    details_hidden: false,
    live_bindings: [],
    count: 1,
    expected_min: null,
    expected_max: null,
    drift: [],
    single_point_of_failure: false,
    held_elsewhere: [],
    declared: {},
    ...extra,
  }) as any;

// The example infosystem: four machines, each with its volumes.
const COMPONENTS = [
  component('api', 'application'),
  component('api volumes', 'other', { count: 4 }),
  component('db', 'database', { single_point_of_failure: true }),
  component('db volumes', 'other', { count: 2 }),
  component('lb', 'load-balancer', { single_point_of_failure: true }),
  component('lb volumes', 'other', { single_point_of_failure: true }),
  component('worker', 'application', { single_point_of_failure: true }),
  component('worker volumes', 'other', { count: 2 }),
];

const ANALYSIS = {
  components: COMPONENTS,
  sites: [],
  components_without_site: COMPONENTS.map((c) => c.name),
  single_points_of_failure: ['db', 'lb', 'lb volumes', 'worker'],
  availability: {
    status: 'unknown',
    reason: '',
    missing_promises: ['VMs', 'Volumes'],
  },
};

describe('analysis summary', () => {
  it('finds each volume component by the topology folding rule', () => {
    expect(getVolumeOwnerNames(COMPONENTS)).toEqual(
      new Map([
        ['api volumes', 'api'],
        ['db volumes', 'db'],
        ['lb volumes', 'lb'],
        ['worker volumes', 'worker'],
      ]),
    );
  });

  it('leaves a "volumes" component of another role alone', () => {
    const owners = getVolumeOwnerNames([
      component('api', 'application'),
      component('api volumes', 'database'),
    ]);
    expect(owners.size).toBe(0);
  });

  it('lists a machine once when it and its volumes both are', () => {
    const owners = getVolumeOwnerNames(COMPONENTS);
    expect(foldNames(['lb', 'lb volumes', 'db volumes'], owners)).toEqual([
      'lb',
      'db',
    ]);
  });

  it('counts volume components with their machine', () => {
    const summary = summarizeAnalysis(ANALYSIS as any);
    expect(summary.singlePointsOfFailure.map(({ name }) => name)).toEqual([
      'db',
      'lb',
      'worker',
    ]);
    expect(summary.withoutSite).toEqual(['api', 'db', 'lb', 'worker']);
    expect(summary.missingPromises).toEqual(['VMs', 'Volumes']);
  });

  it('reads the calculated shape: reasons and offerings without a promise', () => {
    const summary = summarizeAnalysis({
      ...ANALYSIS,
      single_points_of_failure: [
        { name: 'db volumes', reason: 'single-copy' },
        { name: 'db', reason: 'single-site' },
      ],
      availability: {
        ...ANALYSIS.availability,
        missing_promises: [{ offering: 'VMs', components: ['api'] }],
      },
    } as any);
    expect(summary.singlePointsOfFailure).toEqual([
      { name: 'db', reason: 'single-copy' },
    ]);
    expect(summary.missingPromises).toEqual(['VMs']);
  });

  it('puts each volume component under its machine row', () => {
    const rows = foldAnalysisRows(COMPONENTS);
    expect(rows.map((row) => row.name)).toEqual(['api', 'db', 'lb', 'worker']);
    expect(rows[0].volumes.map((volume) => volume.name)).toEqual([
      'api volumes',
    ]);
    expect(rows[2].volumes[0].single_point_of_failure).toBe(true);
  });
});
