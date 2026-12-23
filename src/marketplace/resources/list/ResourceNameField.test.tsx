import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ResourceNameField } from './ResourceNameField';

const row = {
  uuid: 'r',
  name: 'cpu',
  state: 'OK',
  paused: true,
  offering_plugin_options: { supports_pausing: true },
} as any;

describe('ResourceNameField', () => {
  it('leaves Paused to the State column where there is one', () => {
    renderWithProviders(<ResourceNameField row={row} hasStateColumn />);
    expect(screen.queryByText('Paused')).not.toBeInTheDocument();
  });

  it('says Paused itself without that column, or when the state says otherwise', () => {
    const { unmount } = renderWithProviders(<ResourceNameField row={row} />);
    expect(screen.getByText('Paused')).toBeInTheDocument();
    unmount();
    renderWithProviders(
      <ResourceNameField row={{ ...row, state: 'Erred' }} hasStateColumn />,
    );
    expect(screen.getByText('Paused')).toBeInTheDocument();
  });
});
