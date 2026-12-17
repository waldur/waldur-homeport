import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceOfferingTermsOfServiceList } from 'waldur-js-client';

import { isStateVisible } from '@/core/stateVisibility';
import { TosViewDialog } from '@/marketplace/offerings/update/tos/shared/TosViewDialog';
import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { TosConsentWarningBanner } from './TosConsentWarningBanner';

vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-redux')>()),
  useDispatch: () => vi.fn(),
}));

vi.mock('@/core/stateVisibility', () => ({
  isStateVisible: vi.fn(() => true),
}));

const renderBanner = (
  requiresConsent?: boolean,
  offering: { uuid?: string; name?: string } = { name: 'HPC' },
) =>
  renderWithProviders(
    <TosConsentWarningBanner
      offering={offering}
      requiresConsent={requiresConsent}
      refetch={vi.fn()}
    />,
  );

// Who is asked is the server's decision (the resource's
// user_requires_reconsent); the banner follows it.
describe('TosConsentWarningBanner', () => {
  beforeEach(() => {
    vi.mocked(isStateVisible).mockReturnValue(true);
  });

  it('shows when the resource requires the user to consent', async () => {
    renderBanner(true);
    expect(await screen.findByText('Review in profile')).toBeInTheDocument();
  });

  it('is hidden when the resource does not require consent', () => {
    renderBanner(false);
    expect(screen.queryByText('Review in profile')).toBeNull();
  });

  it('is hidden while the flag is not loaded', () => {
    renderBanner(undefined);
    expect(screen.queryByText('Review in profile')).toBeNull();
  });

  it('opens the terms when the profile page is switched off', async () => {
    vi.mocked(isStateVisible).mockReturnValue(false);
    vi.mocked(marketplaceOfferingTermsOfServiceList).mockResolvedValue({
      data: [
        {
          uuid: 'tos-1',
          version: '1.0',
          terms_of_service: 'Be kind.',
          has_user_consent: false,
        },
      ],
    } as any);
    const user = userEvent.setup();
    const refetch = vi.fn();
    renderWithProviders(
      <TosConsentWarningBanner
        offering={{ uuid: 'off-1', name: 'HPC' }}
        requiresConsent
        refetch={refetch}
      />,
    );

    await user.click(await screen.findByText('Review terms'));

    await waitFor(() =>
      expect(marketplaceOfferingTermsOfServiceList).toHaveBeenCalledWith({
        query: { offering_uuid: 'off-1', is_active: true },
      }),
    );
    expect(useModal().openDialog).toHaveBeenCalledWith(TosViewDialog, {
      resolve: {
        tos: expect.objectContaining({ uuid: 'tos-1' }),
        offering: { uuid: 'off-1', name: 'HPC' },
        refetch,
      },
      size: 'lg',
    });
    expect(useNotify().showError).not.toHaveBeenCalled();
  });
});
