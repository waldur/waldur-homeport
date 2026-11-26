import { describe, expect, it } from 'vitest';

import {
  describeCheckName,
  getCaptureModeLabel,
  getCheckTypeLabel,
  getStageLabel,
} from './labels';

describe('DR labels', () => {
  it('names the stages the DR service and the plan report', () => {
    expect(getStageLabel('snapshot')).toBe('Snapshot');
    expect(getStageLabel('upload')).toBe('Upload');
    expect(getStageLabel('restore')).toBe('Restore');
    expect(getStageLabel('verify')).toBe('Verify');
    expect(getStageLabel('cleanup')).toBe('Cleanup');
    expect(getStageLabel('transfer')).toBe('Transfer');
    expect(getStageLabel('boot')).toBe('Boot');
    expect(getStageLabel('checks')).toBe('Checks');
    // A stage the portal does not know yet shows as it is.
    expect(getStageLabel('warp')).toBe('warp');
  });

  it('names the capture modes', () => {
    expect(getCaptureModeLabel('full')).toBe('Full');
    expect(getCaptureModeLabel('synthetic-full')).toBe('Synthetic full');
    expect(getCaptureModeLabel('rbd-export-diff')).toBe('rbd-export-diff');
  });

  it('names a reported check by its type, keeping what it checks', () => {
    expect(describeCheckName('manifest-schema')).toBe(
      'Manifest matches the schema',
    );
    expect(describeCheckName('checksum')).toBe('Checksums');
    expect(describeCheckName('vm-running is-web-1')).toBe(
      'VM is running is-web-1',
    );
    expect(describeCheckName('guest-agent is-db-1')).toBe(
      'Guest agent answers is-db-1',
    );
    expect(describeCheckName('tcp is-web-1 -> is-db-1:5432')).toBe(
      'TCP connection is-web-1 -> is-db-1:5432',
    );
    expect(describeCheckName('http is-web-1:80/healthz')).toBe(
      'HTTP request is-web-1:80/healthz',
    );
    expect(describeCheckName('GET /healthz')).toBe('GET /healthz');
  });

  it('names the check types a person picks', () => {
    expect(getCheckTypeLabel('vm-running')).toBe('VM running');
    expect(getCheckTypeLabel('custom')).toBe('custom');
  });
});
