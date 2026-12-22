import { describe, expect, it } from 'vitest';

import { recommendedLines } from './ContributionsTable';

const component = (type: string, name: string) => ({
  type,
  name,
  measured_unit: 'hours',
  billing_type: 'limit',
});

const request = (components: ReturnType<typeof component>[]) =>
  ({
    limits: {},
    requested_offering: { uuid: 'offering-1', components },
  }) as any;

describe('recommendedLines', () => {
  it('labels a component found only on a later request of the offering', () => {
    expect(
      recommendedLines(
        [
          request([component('cpu', 'CPU')]),
          request([component('cpu', 'CPU'), component('gpu', 'GPU')]),
        ],
        { cpu: 100, gpu: 7 },
      ),
    ).toEqual(['CPU: 100 hours', 'GPU: 7 hours']);
  });

  it('lists nothing without a recommendation', () => {
    expect(
      recommendedLines([request([component('cpu', 'CPU')])], null),
    ).toEqual([]);
  });
});
