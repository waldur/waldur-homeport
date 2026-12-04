import { screen } from '@testing-library/react';
import { FC } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDrProfiles } from 'waldur-infosystem';
import {
  infosystemDrGatesList,
  infosystemDrProfilesList,
} from 'waldur-js-client';

import { renderWithProviders } from '../test/render';
import { mockListResponse } from '../test/utils';

import { useGates } from './gates';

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
});
