import { describe, expect, it } from 'vitest';

import { addReleaseStep } from './releaseStep';

const steps = [
  { id: 'step-general' },
  { id: 'step-plan' },
  { id: 'step-final-configuration' },
] as any[];

const ids = (list) => list.map(({ id }) => id);

describe('addReleaseStep', () => {
  it('leaves the steps alone for an offering without releases', () => {
    expect(addReleaseStep(steps, { plugin_options: {} })).toBe(steps);
  });

  it('adds the step after the plan, named by the offering', () => {
    const result = addReleaseStep(steps, {
      plugin_options: {
        releases_enabled: true,
        release_label: 'Platform version',
      },
    });
    expect(ids(result)).toEqual([
      'step-general',
      'step-plan',
      'step-release',
      'step-final-configuration',
    ]);
    expect(result[2]).toMatchObject({
      label: 'Platform version',
      required: false,
      requiredFields: [],
    });
  });

  it('goes before the final configuration when there is no plan step', () => {
    const result = addReleaseStep([steps[0], steps[2]], {
      plugin_options: { releases_enabled: true },
    });
    expect(ids(result)).toEqual([
      'step-general',
      'step-release',
      'step-final-configuration',
    ]);
  });

  it('requires a release when the offering does', () => {
    const result = addReleaseStep(steps, {
      plugin_options: { releases_enabled: true, release_required: true },
    });
    expect(result[2]).toMatchObject({
      label: 'Release',
      required: true,
      requiredFields: ['release_version'],
    });
  });
});
