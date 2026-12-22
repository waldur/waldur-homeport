import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { getComponentsAndUsages } from '../usage/utils';

import { UsageCard } from './UsageCard';

// waldur-js-client is mocked globally (test/mocks/modal.js).

vi.mock('../usage/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../usage/utils')>()),
  getComponentsAndUsages: vi.fn(),
}));

vi.mock('../usage/UsageExportDropdown', () => ({
  UsageExportDropdown: () => null,
}));

const resource = {
  uuid: 'resource-uuid',
  name: 'Allocation',
  state: 'OK',
  created: '2026-01-15T10:00:00Z',
  is_usage_based: true,
  is_limit_based: false,
} as any;

const answer = (team: Promise<unknown>) => {
  vi.mocked(sdk.marketplaceResourcesTeamList).mockReturnValue(team as any);
  vi.mocked(getComponentsAndUsages).mockResolvedValue({
    components: [],
    usages: [],
    userUsages: [],
  } as any);
};

const httpError = (status: number) => ({ status, response: { status } });

const renderCard = async (providerView = false) => {
  renderWithProviders(
    <UsageCard resource={resource} providerView={providerView} />,
  );
  // The usage query has settled once the card body leaves its spinner.
  await screen.findByText('Offering does not have any usage-based components.');
};

describe('UsageCard', () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it.each([403, 404])(
    'shows no error when the team route answers %s',
    async (status) => {
      // A role only on a resource project, or a site-wide role, may see the
      // resource's usage but not list its project's members.
      answer(Promise.reject(httpError(status)));

      await renderCard();
      await waitFor(() =>
        expect(sdk.marketplaceResourcesTeamList).toHaveBeenCalled(),
      );

      expect(screen.queryByText('Error')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Reload' }),
      ).not.toBeInTheDocument();
    },
  );

  it('offers a retry when the team fails otherwise', async () => {
    answer(Promise.reject(httpError(500)));

    await renderCard();

    expect(
      await screen.findByRole('button', { name: 'Reload' }),
    ).toBeInTheDocument();
  });

  it('reads through the provider endpoints in the provider view', async () => {
    // The consumer's routes answer 404 to a role only on the offering's side.
    const member = (name: string) => ({
      uuid: name,
      username: `${name}@example.com`,
      full_name: name,
      offering_user_username: `${name}-login`,
    });
    vi.mocked(sdk.marketplaceProviderResourcesTeamList).mockResolvedValue({
      data: [member('Alice'), member('Bob')],
    } as any);
    vi.mocked(getComponentsAndUsages).mockResolvedValue({
      components: [],
      usages: [],
      userUsages: [{ username: 'Alice-login', usage: 1 }],
    } as any);

    await renderCard(true);

    expect(getComponentsAndUsages).toHaveBeenCalledWith(
      'resource-uuid',
      expect.any(Number),
      expect.objectContaining({ providerView: true }),
    );
    expect(sdk.marketplaceProviderResourcesTeamList).toHaveBeenCalledWith({
      path: { uuid: 'resource-uuid' },
    });
    expect(sdk.marketplaceResourcesTeamList).not.toHaveBeenCalled();

    // Only members with usage are offered.
    await userEvent.click(await screen.findByRole('combobox'));
    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });

  it('keeps the filter while a user is selected and the period has none', async () => {
    vi.mocked(sdk.marketplaceResourcesTeamList).mockResolvedValue({
      data: [
        {
          uuid: 'alice',
          full_name: 'Alice',
          offering_user_username: 'alice-login',
        },
      ],
    } as any);
    const answerUsages = (userUsages: unknown[]) =>
      vi.mocked(getComponentsAndUsages).mockResolvedValue({
        components: [],
        usages: [],
        userUsages,
      } as any);
    answerUsages([{ username: 'alice-login', usage: 1 }]);
    await renderCard();
    await userEvent.click(await screen.findByRole('combobox'));
    await userEvent.click(await screen.findByText('Alice'));

    answerUsages([]);
    await userEvent.click(screen.getByText('From creation'));
    await waitFor(() =>
      expect(getComponentsAndUsages).toHaveBeenCalledTimes(2),
    );
    await screen.findByText(
      'Offering does not have any usage-based components.',
    );

    // Still shown, so the selection can be seen and cleared.
    await userEvent.click(screen.getByRole('button', { name: 'Remove Alice' }));
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});
