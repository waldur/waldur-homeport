import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ExportMenu } from './ExportMenu';

// The module waldur-ui's menu draws with, by its path: mocking the package's
// re-export would not reach the menu's own import.
vi.mock('../../../packages/ui/src/SvgExport/exportSvg', () => ({
  downloadPng: vi.fn().mockRejectedValue(new Error('Too large')),
  downloadSvg: vi.fn(),
}));

describe('ExportMenu', () => {
  it('reports a PNG that cannot be drawn in a toast', async () => {
    const user = userEvent.setup();
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    renderWithProviders(<ExportMenu getSvg={() => svg} name="timeline" />);
    await user.click(screen.getByRole('button', { name: 'Export' }));
    await user.click(screen.getByRole('menuitem', { name: 'PNG' }));
    await vi.waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith('Too large'),
    );
  });
});
