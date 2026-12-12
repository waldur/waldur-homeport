import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ExportMenu } from './ExportMenu';
import { downloadPng, downloadSvg } from './exportSvg';

vi.mock('./exportSvg', () => ({
  downloadPng: vi.fn(),
  downloadSvg: vi.fn(),
}));

describe('ExportMenu', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(downloadPng).mockResolvedValue(undefined);
  });

  const open = async () => {
    const user = userEvent.setup();
    renderWithProviders(<ExportMenu getSvg={() => svg} name="timeline" />);
    await user.click(screen.getByRole('button', { name: 'Export' }));
    return user;
  };

  it('offers PNG and SVG under one Export menu', async () => {
    await open();
    expect(
      screen.getAllByRole('menuitem').map((item) => item.textContent),
    ).toEqual(['PNG', 'SVG']);
  });

  it('downloads the drawing as PNG', async () => {
    const user = await open();
    await user.click(screen.getByRole('menuitem', { name: 'PNG' }));
    expect(downloadPng).toHaveBeenCalledWith(svg, 'timeline');
    expect(downloadSvg).not.toHaveBeenCalled();
  });

  it('downloads the drawing as SVG', async () => {
    const user = await open();
    await user.click(screen.getByRole('menuitem', { name: 'SVG' }));
    expect(downloadSvg).toHaveBeenCalledWith(svg, 'timeline');
  });

  it('reports a PNG that cannot be drawn', async () => {
    vi.mocked(downloadPng).mockRejectedValue(new Error('Too large'));
    const user = await open();
    await user.click(screen.getByRole('menuitem', { name: 'PNG' }));
    await vi.waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith('Too large'),
    );
  });
});
