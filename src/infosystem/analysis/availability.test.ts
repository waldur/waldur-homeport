import { afterEach, describe, expect, it } from 'vitest';

import { LanguageUtilsService } from 'waldur-i18n-runtime';

import {
  formatDowntime,
  formatFactor,
  formatPercent,
  formatResult,
  getAvailability,
  getComponentDetailLines,
  getComponentLines,
  getPathLines,
  getSinglePoints,
} from './availability';
import {
  LAB_ANALYSIS,
  LAB_AVAILABILITY,
  PRE_SITE_AVAILABILITY,
} from './fixtures/labAvailability';

const lab = LAB_AVAILABILITY as any;
const preSite = PRE_SITE_AVAILABILITY as any;

describe('availability', () => {
  it('tells the calculated shape from the older one', () => {
    expect(getAvailability(LAB_ANALYSIS as any)).toBe(LAB_AVAILABILITY);
    expect(
      getAvailability({
        availability: { status: 'unknown', reason: '', missing_promises: [] },
      } as any),
    ).toBeNull();
  });

  it('formats percentages without rounding up to 100%', () => {
    expect(formatPercent(0.9975002)).toBe('99.75%');
    expect(formatPercent(0.999999)).toBe('99.9999%');
    expect(formatPercent(1)).toBe('100.00%');
  });

  describe('in German', () => {
    afterEach(() => {
      LanguageUtilsService.currentLanguage = undefined;
    });

    it('writes percentages and factors with a decimal comma', () => {
      LanguageUtilsService.currentLanguage = { code: 'de', label: 'de' };
      expect(formatPercent(0.9985)).toBe('99,85\u00a0%');
      expect(formatPercent(0.999999)).toBe('99,9999\u00a0%');
      expect(formatFactor(0.9995)).toBe('0,9995');
      expect(formatResult(0.9995)).toBe('0,99950');
    });
  });

  it('formats factors and results in English', () => {
    expect(formatFactor(0.9995)).toBe('0.9995');
    expect(formatFactor(null)).toBe('?');
    expect(formatResult(0.9995)).toBe('0.99950');
    expect(formatResult(0.99999999)).toBe('0.99999999');
  });

  it('formats downtime in days, hours and minutes', () => {
    expect(formatDowntime(1313.87)).toBe('21 h 54 m');
    expect(formatDowntime(45)).toBe('45 m');
    expect(formatDowntime(5256)).toBe('3 d 15 h');
  });

  it('works out the pool of each component of the lab, its site apart', () => {
    const [web, app, db] = lab.components;
    expect(getComponentLines(web)).toEqual([
      'P(is-web) = 1 − (1 − 0.999)² = 0.999999',
    ]);
    expect(getComponentLines(app)).toEqual([
      'P(is-app) = 1 − (1 − 0.999)² = 0.999999',
    ]);
    expect(getComponentLines(db)).toEqual(['P(is-db) = 0.999']);
    expect(getComponentDetailLines(web)).toEqual([
      'P(is-web) = 1 − (1 − 0.999)² = 0.999999',
      'A(is-web) = s(lab-cloud) × P(is-web) = 0.9995 × 0.999999 = 0.99950',
    ]);
  });

  it('counts the shared site once on the service path', () => {
    expect(getPathLines(lab)).toEqual([
      'A = s(lab-cloud) × P(is-web) × P(is-app) × P(is-db)',
      '  = 0.9995 × 0.999999 × 0.999999 × 0.999 = 0.99850',
    ]);
  });

  it('weighs the combinations of several sites', () => {
    const lines = getPathLines({
      ...lab,
      value: 0.99899,
      method: 'approximate',
      sites: [
        { site: 'a', value: 0.9995 },
        { site: 'b', value: 0.999 },
      ],
    });
    expect(lines.slice(0, 2)).toEqual(['s(a) = 0.9995', 's(b) = 0.999']);
    expect(lines[lines.length - 1]).toBe('  ≈ 0.99899');
  });

  it('works out each component of a backend without site factors', () => {
    const [web, , db] = preSite.components;
    expect(getComponentLines(web)).toEqual([
      'is-web = 0.9995 × (1 − (1 − 0.999)²) = 0.99950',
    ]);
    expect(getComponentLines(db)).toEqual(['is-db = 0.9995 × 0.999 = 0.99850']);
    expect(getComponentDetailLines(db)).toEqual([
      'is-db = 0.9995 × 0.999 = 0.99850',
    ]);
  });

  it('works out a component over two sites', () => {
    const site = (name: string) => ({
      site: name,
      site_value: 0.9995,
      resources: [{ name: `db-${name}`, offering: 'VM', value: 0.999 }],
      pool_value: 0.999,
      value: 0.9985005,
    });
    const lines = getComponentLines({
      name: 'db',
      value: 1 - 0.0014995 ** 2,
      required_count: 1,
      sites: [site('a'), site('b')],
    });
    expect(lines).toEqual([
      'db @ a = 0.9995 × 0.999 = 0.99850',
      'db @ b = 0.9995 × 0.999 = 0.99850',
      'db = 1 − (1 − 0.99850)² = 0.999998',
    ]);
  });

  it('names the quorum of a component that needs two copies', () => {
    const quorum = {
      name: 'db',
      value: 0.99949,
      required_count: 2,
      sites: [
        {
          site: 'a',
          site_value: 0.9995,
          resources: [1, 2, 3].map((n) => ({
            name: `db-${n}`,
            offering: 'VM',
            value: 0.999,
          })),
          pool_value: 0.999997,
          value: 0.99949,
        },
      ],
    };
    expect(getComponentLines(quorum)).toEqual([
      'db = 0.9995 × P(≥ 2 of 3 up) = 0.9995 × 0.999997 = 0.99949',
    ]);
    expect(getComponentLines({ ...quorum, pool_value: 0.999997 })).toEqual([
      'P(db) = P(≥ 2 of 3 up) = 0.999997',
    ]);
  });

  it('multiplies the components of a backend without site factors', () => {
    expect(getPathLines(preSite)).toEqual([
      'A = A(is-web) × A(is-app) × A(is-db)',
      '  = 0.99950 × 0.99950 × 0.99850 = 0.99750',
    ]);
  });

  it('gives an upper bound when a promise is missing', () => {
    const partial = {
      ...preSite,
      status: 'partial',
      value: null,
      at_most: 0.9985,
      components: preSite.components.map((component) =>
        component.name === 'is-app' ? { ...component, value: null } : component,
      ),
    };
    expect(getPathLines(partial)[1]).toBe(
      '  ≤ 0.99950 × 1 × 0.99850 ≤ 0.99850',
    );
    const sitePartial = {
      ...lab,
      status: 'partial',
      value: null,
      at_most: 0.9985,
      components: lab.components.map((component) =>
        component.name === 'is-app'
          ? { ...component, value: null, pool_value: null }
          : component,
      ),
    };
    expect(getPathLines(sitePartial)[1]).toBe(
      '  ≤ 0.9995 × 0.999999 × 1 × 0.999 ≤ 0.99850',
    );
  });

  it('reads the single points of failure in either shape', () => {
    expect(getSinglePoints(LAB_ANALYSIS as any)).toEqual([
      { name: 'is-db', reason: 'single-copy' },
      { name: 'is-web', reason: 'single-site' },
    ]);
    expect(
      getSinglePoints({ single_points_of_failure: ['db'] } as any),
    ).toEqual([{ name: 'db', reason: null }]);
  });
});
