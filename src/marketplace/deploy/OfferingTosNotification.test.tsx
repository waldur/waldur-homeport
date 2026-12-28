import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { marketplaceOfferingTermsOfServiceList } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { OfferingTosNotification } from './OfferingTosNotification';

const offering = {
  uuid: 'offering-uuid',
  privacy_policy_link: undefined as string | undefined,
};

const renderNotice = (props: { privacy_policy_link?: string } = {}) =>
  renderWithProviders(
    <OfferingTosNotification
      offering={{ ...offering, privacy_policy_link: props.privacy_policy_link }}
    />,
  );

describe('OfferingTosNotification', () => {
  beforeEach(() => {
    vi.mocked(marketplaceOfferingTermsOfServiceList).mockResolvedValue({
      data: [],
    } as any);
  });

  it('points the project team at the terms instead of recording the orderer as agreeing', async () => {
    vi.mocked(marketplaceOfferingTermsOfServiceList).mockResolvedValue({
      data: [
        {
          is_active: true,
          terms_of_service: 'Be kind.',
        },
      ],
    } as any);

    renderNotice();

    expect(
      await screen.findByText(/Project members accept/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'terms of service' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/You also agree/)).not.toBeInTheDocument();
  });

  it('mentions the privacy policy alongside the terms without an agreement', async () => {
    vi.mocked(marketplaceOfferingTermsOfServiceList).mockResolvedValue({
      data: [
        {
          is_active: true,
          terms_of_service: 'Be kind.',
        },
      ],
    } as any);

    renderNotice({ privacy_policy_link: 'https://example.com/privacy' });

    expect(await screen.findByText(/See the provider/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'terms of service' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'privacy policy' }),
    ).toHaveAttribute('href', 'https://example.com/privacy');
    expect(screen.queryByText(/You also agree/)).not.toBeInTheDocument();
  });

  it('links the privacy policy without saying the orderer agrees to it', async () => {
    renderNotice({ privacy_policy_link: 'https://example.com/privacy' });

    expect(await screen.findByText(/See the provider/)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'privacy policy' }),
    ).toHaveAttribute('href', 'https://example.com/privacy');
    expect(screen.queryByText(/You also agree/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Project members accept/),
    ).not.toBeInTheDocument();
  });

  it('shows nothing when the offering publishes neither', async () => {
    renderNotice();

    await vi.waitFor(() => {
      expect(marketplaceOfferingTermsOfServiceList).toHaveBeenCalled();
    });
    expect(
      screen.queryByText(/terms of service|privacy policy/),
    ).not.toBeInTheDocument();
  });
});
