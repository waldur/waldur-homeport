import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isFeatureVisible } from '@/features/connect';
import { InfosystemFeatures } from '@/FeaturesEnums';
import { renderWithProviders } from '@/test/harness';

import { InfosystemsListMenu } from './InfosystemsListMenu';

vi.mock('@/features/connect', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isFeatureVisible: vi.fn(),
}));

vi.mock('./MenuItem', () => ({
  MenuItem: ({ title, state }: { title: string; state: string }) => (
    <div data-state={state}>{title}</div>
  ),
}));

describe('InfosystemsListMenu', () => {
  beforeEach(() => vi.mocked(isFeatureVisible).mockReset());

  it('opens the list of infosystems when the feature is on', () => {
    vi.mocked(isFeatureVisible).mockImplementation(
      (feature) => feature === InfosystemFeatures.enabled,
    );
    renderWithProviders(<InfosystemsListMenu />);
    expect(screen.getByText('Infosystems')).toHaveAttribute(
      'data-state',
      'infosystems',
    );
  });

  it('is left out when the feature is off', () => {
    vi.mocked(isFeatureVisible).mockReturnValue(false);
    renderWithProviders(<InfosystemsListMenu />);
    expect(screen.queryByText('Infosystems')).not.toBeInTheDocument();
  });
});
