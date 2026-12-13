import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AgentConfigurationStatus } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { describeChange } from './agentConfigurationStatus';
import { AgentConfigurationStatusTable } from './AgentConfigurationStatusTable';

const status = (
  overrides: Partial<AgentConfigurationStatus> = {},
): AgentConfigurationStatus => ({
  agent_mode: 'order_process',
  loaded_version: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  current_version: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  reported_at: '2026-12-13T10:00:00Z',
  restart_needed: false,
  changes_known: true,
  changes: [],
  ...overrides,
});

describe('describeChange', () => {
  it('names the backends of a role', () => {
    expect(
      describeChange({
        section: 'role',
        key: 'reporting_backend',
        change: 'changed',
        fields: [],
        old_backend: 'slurm',
        new_backend: null,
      }),
    ).toBe('Role reporting_backend: slurm → off');
  });

  it('names the fields of a component', () => {
    expect(
      describeChange({
        section: 'component',
        key: 'node',
        change: 'changed',
        fields: ['unit_factor', 'limit'],
        old_backend: null,
        new_backend: null,
      }),
    ).toBe('Component node changed (unit_factor, limit)');
  });

  it('names a backend setting by its key only', () => {
    expect(
      describeChange({
        section: 'backend_setting',
        key: 'allocation_prefix',
        change: 'added',
        fields: [],
        old_backend: null,
        new_backend: null,
      }),
    ).toBe('Backend setting allocation_prefix added');
  });
});

describe('AgentConfigurationStatusTable', () => {
  it('shows no badge for a process on the current version', () => {
    renderWithProviders(
      <AgentConfigurationStatusTable statuses={[status()]} />,
    );
    expect(screen.queryByText('Restart needed')).toBeNull();
    expect(screen.getByText('Runs the current configuration')).toBeTruthy();
    expect(screen.getByText('aaaaaaaaaaaa')).toBeTruthy();
  });

  it('marks a process that needs a restart and lists what changed', () => {
    renderWithProviders(
      <AgentConfigurationStatusTable
        statuses={[
          status(),
          status({
            agent_mode: 'report',
            current_version: 'bbbb',
            restart_needed: true,
            changes: [
              {
                section: 'backend_setting',
                key: 'allocation_prefix',
                change: 'changed',
                fields: [],
                old_backend: null,
                new_backend: null,
              },
              {
                section: 'policy',
                key: 'grace_ratio',
                change: 'added',
                fields: [],
                old_backend: null,
                new_backend: null,
              },
            ],
          }),
        ]}
      />,
    );
    expect(screen.getAllByText('Restart needed')).toHaveLength(1);
    expect(
      screen.getByText('Backend setting allocation_prefix changed'),
    ).toBeTruthy();
    expect(
      screen.getByText('Periodic usage policy grace_ratio added'),
    ).toBeTruthy();
  });

  it('says the changes cannot be listed when Waldur no longer keeps the version', () => {
    renderWithProviders(
      <AgentConfigurationStatusTable
        statuses={[status({ restart_needed: true, changes_known: false })]}
      />,
    );
    expect(screen.getByText('Restart needed')).toBeTruthy();
    expect(
      screen.getByText(
        'Waldur no longer keeps the version this process loaded, so the changes cannot be listed.',
      ),
    ).toBeTruthy();
  });
});
