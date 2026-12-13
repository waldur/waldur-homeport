import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceSiteAgentIdentitiesConfigurationStatusList,
  marketplaceSiteAgentIdentitiesList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { AgentRestartStatusButton } from './AgentRestartStatus';

const offering = { uuid: 'offering-uuid', name: 'HPC monthly' } as any;

const reported = (restart_needed: boolean) =>
  ({
    data: [
      {
        agent_mode: 'order_process',
        loaded_version: 'aaaa',
        current_version: restart_needed ? 'bbbb' : 'aaaa',
        reported_at: '2026-12-13T10:00:00Z',
        restart_needed,
        changes_known: true,
        changes: [],
      },
    ],
  }) as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(marketplaceSiteAgentIdentitiesList).mockResolvedValue({
    data: [{ uuid: 'identity-uuid', name: 'agent-offering-uuid' }],
  } as any);
});

describe('AgentRestartStatusButton', () => {
  it('is hidden while no agent process has reported', async () => {
    vi.mocked(
      marketplaceSiteAgentIdentitiesConfigurationStatusList,
    ).mockResolvedValue({ data: [] } as any);
    renderWithProviders(<AgentRestartStatusButton offering={offering} />);
    await waitFor(() =>
      expect(
        marketplaceSiteAgentIdentitiesConfigurationStatusList,
      ).toHaveBeenCalled(),
    );
    expect(screen.queryByTestId('agent-restart-status-button')).toBeNull();
  });

  it('says a restart is needed when a process runs an older version', async () => {
    vi.mocked(
      marketplaceSiteAgentIdentitiesConfigurationStatusList,
    ).mockResolvedValue(reported(true));
    renderWithProviders(<AgentRestartStatusButton offering={offering} />);
    expect(await screen.findByText('Restart needed')).toBeTruthy();
  });

  it('says the agent is current otherwise', async () => {
    vi.mocked(
      marketplaceSiteAgentIdentitiesConfigurationStatusList,
    ).mockResolvedValue(reported(false));
    renderWithProviders(<AgentRestartStatusButton offering={offering} />);
    expect(
      await screen.findByText('Agent runs the current configuration'),
    ).toBeTruthy();
  });
});
