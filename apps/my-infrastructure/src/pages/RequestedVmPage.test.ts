import { describe, expect, it } from 'vitest';

import { requestSteps } from './RequestedVmPage';

describe('requestSteps', () => {
  it('waits at approval', () => {
    expect(
      requestSteps('pending-consumer').map((step) => [step.key, step.state]),
    ).toEqual([
      ['requested', 'done'],
      ['approval', 'current'],
      ['setup', 'next'],
      ['ready', 'next'],
    ]);
  });

  it('adds the provider step once approved', () => {
    expect(
      requestSteps('pending-provider').map((step) => [step.key, step.state]),
    ).toEqual([
      ['requested', 'done'],
      ['approval', 'done'],
      ['provider', 'current'],
      ['setup', 'next'],
      ['ready', 'next'],
    ]);
  });

  it('is being set up once approved', () => {
    expect(
      requestSteps('executing').map((step) => [step.key, step.state]),
    ).toEqual([
      ['requested', 'done'],
      ['approval', 'done'],
      ['setup', 'current'],
      ['ready', 'next'],
    ]);
  });
});
