import { waitFor } from '@testing-library/react';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplacePlansUsageStatsList,
  marketplaceSlurmPeriodicUsagePoliciesList,
} from 'waldur-js-client';

import { usePageTabsTransmitter } from '@/navigation/usePageTabsTransmitter';
import { SITE_AGENT_PLUGIN } from '@/site-agent/constants';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { OfferingDetailsUIView } from './OfferingDetailsUIView';

vi.mock('@/navigation/usePageTabsTransmitter', () => ({
  usePageTabsTransmitter: vi.fn(() => ({ tabSpec: {} })),
}));

const policyTabs = () => {
  const tabs = vi.mocked(usePageTabsTransmitter).mock.lastCall[0];
  return tabs
    .find((tab) => tab.key === 'policy')
    .children.map((tab) => tab.key);
};

const renderView = (enabled: boolean, policies: any[]) => {
  vi.mocked(marketplaceSlurmPeriodicUsagePoliciesList).mockResolvedValue(
    mockListResponse(policies),
  );
  return renderWithProviders(
    <OfferingDetailsUIView
      offeringData={{
        offering: {
          uuid: 'offering-uuid',
          type: SITE_AGENT_PLUGIN,
          components: [],
          plugin_options: { slurm_periodic_policy_enabled: enabled },
        },
      }}
      refetchOffering={vi.fn()}
      isLoadingOffering={false}
      errorOffering={null}
    />,
  );
};

describe('SLURM policy tab of an offering', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'marketplace-offering-details' },
      params: { offering_uuid: 'offering-uuid' },
    } as any);
    vi.mocked(marketplacePlansUsageStatsList).mockResolvedValue(
      mockListResponse([]),
    );
  });

  it('is shown when the option is on, without asking for the policies', () => {
    renderView(true, []);

    expect(policyTabs()).toContain('slurm-policy');
    expect(marketplaceSlurmPeriodicUsagePoliciesList).not.toHaveBeenCalled();
  });

  it('is shown when the option is off and there is a policy', async () => {
    renderView(false, [{ uuid: 'policy-uuid' }]);

    await waitFor(() => expect(policyTabs()).toContain('slurm-policy'));
    expect(marketplaceSlurmPeriodicUsagePoliciesList).toHaveBeenCalledWith({
      query: { scope_uuid: 'offering-uuid' },
    });
  });

  it('is hidden when the option is off and there is no policy', async () => {
    const { queryClient } = renderView(false, []);

    await waitFor(() =>
      expect(
        queryClient.getQueryData(['slurm-policies', 'offering-uuid']),
      ).toEqual([]),
    );
    expect(policyTabs()).toEqual(['cost-policy', 'usage-policy']);
  });
});
