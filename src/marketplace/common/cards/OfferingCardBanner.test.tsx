import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Offering } from 'waldur-js-client';

import { ENV } from '@/core/config';

import { OfferingCardBanner } from './OfferingCardBanner';

vi.mock('@/core/api', () => ({
  getIconUrl: (name: string) => `/api/icons/${name}/`,
}));

const offering = (fields: Partial<Offering>) =>
  ({ name: 'Storage', type: 'Marketplace.Basic', ...fields }) as Offering;

const setPlaceholder = (value?: string) => {
  ENV.plugins = {
    ...ENV.plugins,
    WALDUR_CORE: {
      ...ENV.plugins?.WALDUR_CORE,
      OFFERING_LOGO_PLACEHOLDER: value,
    },
  } as typeof ENV.plugins;
};

describe('OfferingCardBanner', () => {
  afterEach(() => setPlaceholder(undefined));

  it('covers the banner with the offering image', () => {
    render(
      <OfferingCardBanner
        offering={offering({ image: '/banner.png', thumbnail: '/t.png' })}
        stubSize="lg"
      />,
    );
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', '/banner.png');
    expect(img).toHaveClass('object-cover');
  });

  it('shows the thumbnail without cropping it', () => {
    render(
      <OfferingCardBanner
        offering={offering({ thumbnail: '/t.png' })}
        stubSize="lg"
      />,
    );
    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', '/t.png');
    expect(img).toHaveClass('object-contain');
  });

  it('shows the configured default logo through the icons endpoint', () => {
    setPlaceholder('https://example.com/logo.png');
    render(<OfferingCardBanner offering={offering({})} stubSize="lg" />);
    expect(screen.getByRole('img')).toHaveAttribute(
      'src',
      '/api/icons/offering_logo_placeholder/',
    );
  });

  it('shows the icon stub, not a logo, when there is nothing to show', () => {
    render(<OfferingCardBanner offering={offering({})} stubSize="md" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('CubeIcon')).toBeInTheDocument();
  });
});
