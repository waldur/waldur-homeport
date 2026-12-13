import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { downloadPng, downloadSvg } from './exportSvg';
import { SvgExportMenu } from './SvgExportMenu';

vi.mock('./exportSvg', () => ({
  downloadPng: vi.fn(),
  downloadSvg: vi.fn(),
}));

describe('SvgExportMenu', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(downloadPng).mockResolvedValue(undefined);
  });

  const open = async (props: { onError?: (error: Error) => void } = {}) => {
    const user = userEvent.setup();
    render(
      <SvgExportMenu getSvg={() => svg} name="timeline" {...props}>
        <span role="menuitem">Report</span>
      </SvgExportMenu>,
    );
    await user.click(screen.getByRole('button', { name: 'Export' }));
    return user;
  };

  it('offers PNG and SVG under one Export menu, then the extra items', async () => {
    await open();
    expect(
      screen.getAllByRole('menuitem').map((item) => item.textContent),
    ).toEqual(['PNG', 'SVG', 'Report']);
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

  it('hands a PNG that cannot be drawn to the app', async () => {
    const error = new Error('Too large');
    vi.mocked(downloadPng).mockRejectedValue(error);
    const onError = vi.fn();
    const user = await open({ onError });
    await user.click(screen.getByRole('menuitem', { name: 'PNG' }));
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(error));
  });
});
