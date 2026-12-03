import { describe, expect, it } from 'vitest';

import {
  isTransitional,
  loginName,
  powerState,
  vmProblem,
  vmStatus,
} from './vm';

describe('loginName', () => {
  it('names the cloud user of known distributions', () => {
    expect(loginName('Ubuntu 22.04')).toBe('ubuntu');
    expect(loginName('Rocky Linux 9')).toBe('rocky');
    expect(loginName('AlmaLinux 9.4')).toBe('almalinux');
  });

  it('says nothing for an image it does not know', () => {
    expect(loginName('windows-2022')).toBeUndefined();
    expect(loginName(null)).toBeUndefined();
  });
});

describe('vmStatus and powerState', () => {
  it('reads a running VM', () => {
    const vm = { state: 'OK', runtime_state: 'ACTIVE' } as const;
    expect(vmStatus(vm)[0]).toBe('Running');
    expect(powerState(vm)).toMatchObject({ canStop: true, canStart: false });
  });

  it('allows nothing while a VM is busy', () => {
    const vm = { state: 'UPDATING', runtime_state: 'ACTIVE' } as const;
    expect(vmStatus(vm)[0]).toBe('Updating');
    expect(powerState(vm)).toMatchObject({ canStop: false, canStart: false });
  });
});

describe('isTransitional and vmProblem', () => {
  it('waits on a VM between states', () => {
    expect(isTransitional({ state: 'OK', runtime_state: 'ACTIVE' })).toBe(
      false,
    );
    expect(isTransitional({ state: 'UPDATING', runtime_state: 'ACTIVE' })).toBe(
      true,
    );
    expect(isTransitional({ state: 'OK', runtime_state: 'REBOOT' })).toBe(true);
  });

  it('reports what the cloud said went wrong', () => {
    expect(
      vmProblem({
        state: 'ERRED',
        runtime_state: 'ERROR',
        error_message: 'No valid host',
      }),
    ).toBe('No valid host');
    expect(
      vmProblem({ state: 'ERRED', runtime_state: '', error_message: '' }),
    ).toBe('The cloud reported an error but gave no details.');
    expect(
      vmProblem({ state: 'OK', runtime_state: 'ACTIVE', error_message: 'old' }),
    ).toBeUndefined();
  });
});

describe('powerState of an erred VM', () => {
  it('names the problem instead of asking to wait', () => {
    expect(powerState({ state: 'ERRED', runtime_state: 'ACTIVE' })).toEqual({
      canStart: false,
      canStop: false,
      startReason: 'Not available while it has a problem.',
      stopReason: 'Not available while it has a problem.',
    });
  });
});

describe('vmStatus while updating', () => {
  it('says what the backend is doing', () => {
    expect(
      vmStatus({
        state: 'UPDATE_SCHEDULED',
        runtime_state: 'ACTIVE',
        action: 'Stop',
      })[0],
    ).toBe('Stopping');
    expect(
      vmStatus({
        state: 'UPDATING',
        runtime_state: 'ACTIVE',
        action: 'restart',
      })[0],
    ).toBe('Restarting');
    expect(
      vmStatus({ state: 'UPDATING', runtime_state: 'ACTIVE', action: '' })[0],
    ).toBe('Updating');
  });
});
