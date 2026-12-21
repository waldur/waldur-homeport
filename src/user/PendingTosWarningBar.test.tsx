import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCurrentStateAndParams } from '@uirouter/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplacePublicOfferingsList } from 'waldur-js-client';

import { ENV } from '@/core/config';
import { isFeatureVisible } from '@/features/connect';
import { router } from '@/router';
import { useUser } from '@/workspace/hooks';

import { PendingTosWarningBar } from './PendingTosWarningBar';

vi.mock('@/features/connect', () => ({ isFeatureVisible: vi.fn() }));

const offering = (
  name: string,
  managesAccounts = true,
  type = 'Marketplace.Slurm',
) => ({
  uuid: name,
  name,
  type,
  plugin_options: {
    service_provider_can_create_offering_user: managesAccounts,
  },
});

const givenOfferings = (offerings: any[]) =>
  vi.mocked(marketplacePublicOfferingsList).mockResolvedValue({
    data: offerings,
    response: {
      headers: new Headers({ 'x-result-count': String(offerings.length) }),
    },
  } as any);

const onRoute = (name: string) =>
  vi
    .mocked(useCurrentStateAndParams)
    .mockReturnValue({ state: { name }, params: {} } as any);

const renderBar = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PendingTosWarningBar />
    </QueryClientProvider>,
  );

describe('PendingTosWarningBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ENV.plugins = {
      WALDUR_CORE: { ENFORCE_USER_CONSENT_FOR_OFFERINGS: true },
    } as any;
    vi.mocked(isFeatureVisible).mockReturnValue(true);
    vi.mocked(useUser).mockReturnValue({ uuid: 'user' } as any);
    onRoute('project.dashboard');
  });

  it('names a single offering and links to ToS management', async () => {
    givenOfferings([offering('HPC cluster')]);
    renderBar();

    expect(
      await screen.findByText(/Your access to HPC cluster is blocked/),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Review and accept' }),
    );
    expect(router.stateService.go).toHaveBeenCalledWith(
      'profile.tos-management',
    );
  });

  it('counts only offerings whose access waits on consent', async () => {
    givenOfferings([offering('A'), offering('B'), offering('C', false)]);
    renderBar();

    expect(
      await screen.findByText(/Your access to 2 offerings is blocked/),
    ).toBeInTheDocument();
  });

  it('counts remote offerings, whose access also waits on consent', async () => {
    givenOfferings([
      offering('A'),
      offering('Remote', false, 'Waldur.RemoteOffering'),
    ]);
    renderBar();

    expect(
      await screen.findByText(/Your access to 2 offerings is blocked/),
    ).toBeInTheDocument();
  });

  it('asks for offerings the user uses, not only those with an account', async () => {
    givenOfferings([offering('HPC cluster')]);
    renderBar();

    await screen.findByText(/Your access to HPC cluster is blocked/);
    expect(marketplacePublicOfferingsList).toHaveBeenCalledWith({
      query: expect.objectContaining({
        user_uses_offering: true,
        user_has_consent: false,
      }),
    });
  });

  it.each(['profile.tos-management', 'marketplace-resource-details'])(
    'is hidden on %s',
    async (state) => {
      givenOfferings([offering('HPC cluster')]);
      onRoute(state);
      const { container } = renderBar();

      await waitFor(() =>
        expect(marketplacePublicOfferingsList).toHaveBeenCalled(),
      );
      await new Promise((resolve) => setTimeout(resolve));
      expect(container).toBeEmptyDOMElement();
    },
  );

  it.each([
    ['staff', { is_staff: true }],
    ['support', { is_support: true }],
  ])('is shown to %s too', async (_, roles) => {
    vi.mocked(useUser).mockReturnValue({ uuid: 'u', ...roles } as any);
    givenOfferings([offering('HPC cluster')]);
    renderBar();

    expect(
      await screen.findByText(/Your access to HPC cluster is blocked/),
    ).toBeInTheDocument();
  });

  it.each([
    [
      'consent not enforced',
      () => {
        ENV.plugins.WALDUR_CORE.ENFORCE_USER_CONSENT_FOR_OFFERINGS = false;
      },
    ],
    ['feature off', () => vi.mocked(isFeatureVisible).mockReturnValue(false)],
  ])('does not ask the backend: %s', (_, arrange) => {
    arrange();
    const { container } = renderBar();

    expect(container).toBeEmptyDOMElement();
    expect(marketplacePublicOfferingsList).not.toHaveBeenCalled();
  });
});
