import { screen } from '@testing-library/react';
import { FC } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemBindingsList,
  infosystemComponentsList,
  infosystemDependenciesList,
  infosystemDrGatesList,
  infosystemDrProfilesList,
  infosystemEnvironmentsRetrieve,
} from 'waldur-js-client';

import { ENV } from '@/core/config';
import { renderWithProviders } from '@/test/harness';
import { mockListResponse } from '@/test/utils';

import { useGates } from './dr/gates';
import { useDrProfiles } from './dr/queries';
import { useAllComponents } from './estimate/EstimateParts';
import { ResourceInfosystems } from './ResourceInfosystems';
import { useDependencies } from './topology/queries';

/**
 * A list endpoint with two pages: the first says there is a next one, as
 * the API does in its Link header.
 */
const twoPages = (first: object[], second: object[]) =>
  (({ query }) => {
    if (query?.page === 2) {
      return Promise.resolve(
        mockListResponse(second, first.length + second.length),
      );
    }
    const response = mockListResponse(first, first.length + second.length);
    response.response.headers.append(
      'link',
      '<http://example.com/?page=2>; rel="next"',
    );
    return Promise.resolve(response);
  }) as any;

/** Shows how many items a list hook got. */
const Count: FC<{ hook(): { data?: unknown[] } }> = ({ hook }) => {
  const { data } = hook();
  return <span data-testid="count">{data ? data.length : 'loading'}</span>;
};

const expectCount = async (count: number) =>
  expect(
    await screen.findByText(String(count), { selector: '[data-testid=count]' }),
  ).toBeInTheDocument();

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Lists read past their first page', () => {
  it('reads every connection of the infosystem', async () => {
    vi.mocked(infosystemDependenciesList).mockImplementation(
      twoPages([{ uuid: 'd-1' }], [{ uuid: 'd-2' }]),
    );
    renderWithProviders(<Count hook={() => useDependencies('is-1')} />);
    await expectCount(2);
  });

  it('reads every component for the plan', async () => {
    vi.mocked(infosystemComponentsList).mockImplementation(
      twoPages([{ uuid: 'c-1' }], [{ uuid: 'c-2' }]),
    );
    renderWithProviders(<Count hook={() => useAllComponents('is-1')} />);
    await expectCount(2);
  });

  it('reads every gate and every restore target', async () => {
    vi.mocked(infosystemDrGatesList).mockImplementation(
      twoPages(
        [{ uuid: 'g-1', position: 'before-transfer', order: 0 }],
        [{ uuid: 'g-2', position: 'before-handover', order: 0 }],
      ),
    );
    vi.mocked(infosystemDrProfilesList).mockImplementation(
      twoPages([{ uuid: 'p-1' }], [{ uuid: 'p-2' }, { uuid: 'p-3' }]),
    );
    const { unmount } = renderWithProviders(
      <Count hook={() => useGates('is-1')} />,
    );
    await expectCount(2);
    unmount();
    renderWithProviders(<Count hook={() => useDrProfiles('org-1')} />);
    await expectCount(3);
  });

  it('names every infosystem a resource is part of', async () => {
    const features = ENV.FEATURES;
    ENV.FEATURES = { infosystem: { enabled: true } } as any;
    vi.mocked(infosystemEnvironmentsRetrieve).mockImplementation(({ path }) =>
      Promise.resolve({ data: { uuid: path.uuid, name: path.uuid } } as any),
    );
    vi.mocked(infosystemBindingsList).mockImplementation(
      twoPages(
        [{ uuid: 'b-1', environment: 'is-1', component_name: 'db' }],
        [{ uuid: 'b-2', environment: 'is-2', component_name: 'web' }],
      ),
    );
    renderWithProviders(<ResourceInfosystems resourceUuid="r-1" />);
    expect(
      await screen.findByRole('button', { name: '1 more infosystems' }),
    ).toBeInTheDocument();
    ENV.FEATURES = features;
  });
});
