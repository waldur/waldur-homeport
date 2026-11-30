import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NestedScreenshot } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ImagesTab } from './ImagesTab';

const screenshot = (
  overrides: Partial<NestedScreenshot>,
): NestedScreenshot => ({
  uuid: 'screenshot-uuid',
  name: 'Dashboard',
  description: 'Main view',
  image: 'https://example.com/media/screenshots/dashboard.webp',
  thumbnail: 'https://example.com/media/screenshots/dashboard_thumb.jpg',
  created: '2026-01-01T00:00:00Z',
  ...overrides,
});

describe('ImagesTab', () => {
  it('shows the thumbnail when the screenshot has one', () => {
    renderWithProviders(<ImagesTab images={[screenshot({})]} />);

    expect(screen.getByAltText('thumb')).toHaveAttribute(
      'src',
      'https://example.com/media/screenshots/dashboard_thumb.jpg',
    );
  });

  it('falls back to the full image when the thumbnail is null', () => {
    renderWithProviders(
      <ImagesTab images={[screenshot({ thumbnail: null })]} />,
    );

    expect(screen.getByAltText('thumb')).toHaveAttribute(
      'src',
      'https://example.com/media/screenshots/dashboard.webp',
    );
  });
});
