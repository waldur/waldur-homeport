import { describe, expect, it } from 'vitest';

import { canWithdrawRequest, requestSteps } from './RequestedVmPage';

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

describe('canWithdrawRequest', () => {
  it('lets the person who asked withdraw while it waits for approval', () => {
    expect(canWithdrawRequest('pending-consumer', true)).toBe(true);
  });

  it('offers nothing once approved, or to anyone else', () => {
    expect(canWithdrawRequest('pending-provider', true)).toBe(false);
    expect(canWithdrawRequest('executing', true)).toBe(false);
    expect(canWithdrawRequest('pending-consumer', false)).toBe(false);
    // A role that cannot see orders cannot reach its own to withdraw it.
    expect(canWithdrawRequest('pending-consumer', true, false)).toBe(false);
  });
});
