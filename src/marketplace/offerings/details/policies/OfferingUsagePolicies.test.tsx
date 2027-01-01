import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { Provider } from 'react-redux';
import { combineReducers, legacy_createStore as createStore } from 'redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceOfferingUsagePoliciesList,
  marketplaceSlurmPeriodicUsagePoliciesList,
  organizationGroupsList,
} from 'waldur-js-client';

import * as modalActions from '@/modal/actions';
import { tablesReducer } from '@/table/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { fetchGeneralUsagePolicies } from './fetchGeneralUsagePolicies';
import { OfferingUsagePolicies } from './OfferingUsagePolicies';

const policy = (uuid: string, type: string, limit: number) => ({
  uuid,
  scope: 'offering-url',
  scope_name: 'Cluster',
  actions: 'block_creation_of_new_resources',
  period: 1,
  has_fired: false,
  organization_groups: [],
  component_limits_set: [{ type, limit }],
});

const general = policy('general', 'cpu', 10);
const slurm = policy('slurm', 'gpu', 20);

const mockPolicies = (usagePolicies: any[], slurmPolicies: any[]) => {
  vi.mocked(marketplaceOfferingUsagePoliciesList).mockResolvedValue(
    mockListResponse(usagePolicies),
  );
  vi.mocked(marketplaceSlurmPeriodicUsagePoliciesList).mockResolvedValue(
    mockListResponse(slurmPolicies),
  );
};

const request = (currentPage = 1) => ({
  tableKey: 'OfferingUsagePoliciesList',
  currentPage,
  pageSize: 10,
  filter: { scope_uuid: 'offering-uuid', o: '-created' },
});

describe('fetchGeneralUsagePolicies', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("asks for the offering's policies of both kinds", async () => {
    mockPolicies([slurm, general], [slurm]);

    const result = await fetchGeneralUsagePolicies(request());

    expect(result.rows).toEqual([general]);
    expect(result.resultCount).toBe(1);
    for (const list of [
      marketplaceOfferingUsagePoliciesList,
      marketplaceSlurmPeriodicUsagePoliciesList,
    ]) {
      expect(list).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          query: expect.objectContaining({ scope_uuid: 'offering-uuid' }),
        }),
      );
    }
  });

  it('fills the pages with general policies only', async () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      policy(`general-${i}`, 'cpu', i),
    );
    mockPolicies([slurm, ...many], [slurm]);

    const first = await fetchGeneralUsagePolicies(request(1));
    const second = await fetchGeneralUsagePolicies(request(2));

    expect(first.resultCount).toBe(12);
    expect(first.rows).toHaveLength(10);
    expect(second.rows).toHaveLength(2);
  });

  it('fails when the SLURM policies cannot be listed', async () => {
    mockPolicies([slurm, general], []);
    vi.mocked(marketplaceSlurmPeriodicUsagePoliciesList).mockRejectedValue(
      new Error('Server error'),
    );

    await expect(fetchGeneralUsagePolicies(request())).rejects.toThrow(
      'Server error',
    );
  });
});

describe('OfferingUsagePolicies', () => {
  const openDialog = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(organizationGroupsList).mockResolvedValue(mockListResponse([]));
    vi.mocked(useCurrentStateAndParams).mockReturnValue({
      state: { name: 'offering-details' },
      params: {},
    } as any);
    vi.spyOn(modalActions, 'useModal').mockReturnValue({
      openDialog,
      closeDialog: vi.fn(),
    } as any);
  });

  it('leaves SLURM policies out and keeps the limits of a duplicate', async () => {
    mockPolicies([slurm, general], [slurm]);
    renderWithProviders(
      <Provider store={createStore(combineReducers({ tables: tablesReducer }))}>
        <OfferingUsagePolicies
          offering={{ uuid: 'offering-uuid', url: 'offering-url' } as any}
        />
      </Provider>,
    );

    expect(await screen.findByText('cpu: 10')).toBeInTheDocument();
    expect(screen.queryByText('gpu: 20')).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId('actions-toggle'));
    await userEvent.click(await screen.findByText('Duplicate'));

    await waitFor(() => expect(openDialog).toHaveBeenCalledOnce());
    expect(openDialog.mock.calls[0][1].initialValues).toMatchObject({
      component_limits_set: [{ type: 'cpu', limit: 10 }],
    });
  });
});
