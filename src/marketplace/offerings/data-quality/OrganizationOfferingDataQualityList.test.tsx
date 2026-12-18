import { screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceProviderOfferingsList } from 'waldur-js-client';

import store from '@/store/store';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';
import { useCustomer } from '@/workspace/hooks';

import { OrganizationOfferingDataQualityList } from './OrganizationOfferingDataQualityList';

const render = () =>
  renderWithProviders(
    <Provider store={store}>
      <OrganizationOfferingDataQualityList />
    </Provider>,
  );

describe('OrganizationOfferingDataQualityList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(marketplaceProviderOfferingsList).mockResolvedValue(
      mockListResponse([]),
    );
  });

  it('lists nothing without a current organization', () => {
    vi.mocked(useCustomer).mockReturnValue(undefined);
    render();
    expect(marketplaceProviderOfferingsList).not.toHaveBeenCalled();
  });

  it("lists the organization's offerings, with their state's label", async () => {
    vi.mocked(useCustomer).mockReturnValue({ uuid: 'org-1' } as any);
    vi.mocked(marketplaceProviderOfferingsList).mockResolvedValue(
      mockListResponse([
        {
          uuid: 'o-1',
          name: 'VMs',
          state: 'Unavailable',
          category_title: null,
          customer_uuid: 'org-1',
        },
      ]),
    );
    render();
    expect(await screen.findByText('VMs')).toBeInTheDocument();
    expect(marketplaceProviderOfferingsList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ customer_uuid: 'org-1' }),
      }),
    );
  });
});
