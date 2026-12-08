import { describe, expect, it } from 'vitest';

import {
  getDefaultRelease,
  getOrderableReleases,
  getOfferingForOrderForm,
  getReleaseLabel,
  getReleaseOptionLabel,
  isAtLeastAsStable,
} from './utils';

// Newest first, as the API returns them.
const releases = [
  { version: '3.0.0-alpha.1', status: 'available', stability: 'alpha' },
  { version: '2.1.0-beta.2', status: 'available', stability: 'beta' },
  { version: '2.0.0-rc.1', status: 'available', stability: 'rc' },
  { version: '1.2.0', status: 'deprecated', stability: 'stable' },
  { version: '1.1.0', status: 'available', stability: 'stable' },
  { version: '1.0.0', status: 'available', stability: 'stable' },
] as const;

const versions = (list) => list.map((release) => release.version);

describe('isAtLeastAsStable', () => {
  it('ranks alpha < beta < rc < stable', () => {
    expect(isAtLeastAsStable('stable', 'rc')).toBe(true);
    expect(isAtLeastAsStable('rc', 'rc')).toBe(true);
    expect(isAtLeastAsStable('beta', 'rc')).toBe(false);
    expect(isAtLeastAsStable('alpha', 'alpha')).toBe(true);
  });

  it('defaults the minimum to stable', () => {
    expect(isAtLeastAsStable('stable')).toBe(true);
    expect(isAtLeastAsStable('rc')).toBe(false);
  });
});

describe('getOrderableReleases', () => {
  it('keeps only available stable releases by default', () => {
    expect(versions(getOrderableReleases([...releases]))).toEqual([
      '1.1.0',
      '1.0.0',
    ]);
    expect(versions(getOrderableReleases([...releases], null))).toEqual([
      '1.1.0',
      '1.0.0',
    ]);
  });

  it('admits less stable releases down to the minimum, in the given order', () => {
    expect(versions(getOrderableReleases([...releases], 'beta'))).toEqual([
      '2.1.0-beta.2',
      '2.0.0-rc.1',
      '1.1.0',
      '1.0.0',
    ]);
  });

  it('never offers a deprecated release', () => {
    expect(
      versions(getOrderableReleases([...releases], 'alpha')),
    ).not.toContain('1.2.0');
  });
});

describe('getDefaultRelease', () => {
  it('picks the newest stable release over newer pre-releases', () => {
    expect(
      getDefaultRelease(getOrderableReleases([...releases], 'alpha'))?.version,
    ).toBe('1.1.0');
  });

  it('falls back to the newest release when none is stable', () => {
    expect(getDefaultRelease([...releases].slice(0, 3))?.version).toBe(
      '3.0.0-alpha.1',
    );
  });

  it('returns nothing for no releases', () => {
    expect(getDefaultRelease([])).toBeUndefined();
  });
});

describe('getReleaseLabel', () => {
  it('uses the offering label, or Release when empty', () => {
    expect(getReleaseLabel('Platform version')).toBe('Platform version');
    expect(getReleaseLabel('  ')).toBe('Release');
    expect(getReleaseLabel(undefined)).toBe('Release');
  });
});

describe('getReleaseOptionLabel', () => {
  it("reads the label of the offering's release option", () => {
    expect(
      getReleaseOptionLabel({
        options: {
          name: { type: 'string', label: 'Name' },
          release_version: { type: 'release', label: 'Platform version' },
        },
      } as any),
    ).toBe('Platform version');
    expect(getReleaseOptionLabel({ options: {} } as any)).toBe('');
    expect(getReleaseOptionLabel(undefined)).toBe('');
  });
});

describe('getOfferingForOrderForm', () => {
  const options = {
    order: ['name', 'release_version'],
    options: {
      name: { type: 'string', label: 'Name' },
      release_version: { type: 'release', label: 'Release' },
    },
  };

  it('keeps the release option of an offering that publishes releases', () => {
    const offering = {
      options,
      plugin_options: { releases_enabled: true },
    } as any;
    expect(getOfferingForOrderForm(offering)).toBe(offering);
  });

  it('leaves the release option out while releases are off', () => {
    const offering = { options, plugin_options: {} } as any;
    const shown = getOfferingForOrderForm(offering);
    expect(shown.options.order).toEqual(['name']);
    expect(Object.keys(shown.options.options)).toEqual(['name']);
    // The same offering gives the same object.
    expect(getOfferingForOrderForm(offering)).toBe(shown);
  });

  it('returns an offering without a release option as it is', () => {
    const offering = {
      options: { order: ['name'], options: { name: options.options.name } },
      plugin_options: {},
    } as any;
    expect(getOfferingForOrderForm(offering)).toBe(offering);
  });
});
