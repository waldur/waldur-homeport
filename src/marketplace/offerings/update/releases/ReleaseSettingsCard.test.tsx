import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ReleaseSettingsCard } from './ReleaseSettingsCard';

const ADVISORY = 'The agent does not install it.';

const renderCard = (release_advisory: string | null) =>
  renderWithProviders(
    <ReleaseSettingsCard
      offering={
        {
          uuid: 'offering-uuid',
          type: 'Marketplace.SiteAgent',
          plugin_options: { releases_enabled: true },
          release_advisory,
        } as any
      }
      refetch={vi.fn()}
    />,
  );

describe('ReleaseSettingsCard', () => {
  it('shows what the integration leaves to the provider', () => {
    renderCard(ADVISORY);
    expect(screen.getByText(ADVISORY)).toBeInTheDocument();
  });

  it('shows no such warning when there is none', () => {
    renderCard(null);
    expect(screen.getByText('Release settings')).toBeInTheDocument();
    expect(
      screen.queryByText('The site agent does not install releases'),
    ).not.toBeInTheDocument();
  });
});
