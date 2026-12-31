import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureApiClient } from 'waldur-api-client';
import { get } from 'waldur-auth-core';
import { useNotify } from 'waldur-notifications';

import { FileDownloader } from './FileDownloader';

vi.mock('waldur-auth-core', async (original) => ({
  ...(await original<typeof import('waldur-auth-core')>()),
  get: vi.fn(),
}));

describe('FileDownloader', () => {
  const mockUrl = 'http://example.com/file';
  const mockName = 'test.pdf';
  const mockBlob = new Blob(['test content'], { type: 'application/pdf' });

  beforeEach(() => {
    vi.clearAllMocks();
    configureApiClient({ apiEndpoint: 'http://localhost:8080/' });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  it('renders download button with icon', () => {
    render(<FileDownloader url={mockUrl} name={mockName} />);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });

  it('renders custom children instead of the default icon', () => {
    render(
      <FileDownloader url={mockUrl} name={mockName}>
        Download PDF
      </FileDownloader>,
    );
    expect(
      screen.getByRole('button', { name: 'Download PDF' }),
    ).toBeInTheDocument();
  });

  it('downloads via authenticated GET instead of navigating to the file URL', async () => {
    const user = userEvent.setup();
    vi.mocked(get).mockResolvedValue(mockBlob as any);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this).toHaveAttribute('href', 'blob:file');
        expect(this).toHaveAttribute('download', mockName);
        expect(this.isConnected).toBe(true);
      });

    render(<FileDownloader url={mockUrl} name={mockName} />);
    await user.click(screen.getByRole('button'));

    expect(get).toHaveBeenCalledWith(mockUrl, undefined);
    expect(URL.createObjectURL).toHaveBeenCalledWith(mockBlob);
    expect(click).toHaveBeenCalledOnce();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:file');
  });

  it('shows loading spinner while downloading', async () => {
    const user = userEvent.setup();
    vi.mocked(get).mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve({ data: mockBlob } as any), 100),
        ),
    );

    render(<FileDownloader url={mockUrl} name={mockName} />);

    await user.click(screen.getByRole('button'));
    await waitFor(() => {
      expect(screen.getByTestId('SpinnerIcon')).toBeInTheDocument();
    });
  });

  it('shows error notification when download fails', async () => {
    const user = userEvent.setup();
    const error = new Error('Download failed');
    vi.mocked(get).mockRejectedValue(error);

    render(<FileDownloader url={mockUrl} name={mockName} />);

    await user.click(screen.getByRole('button'));

    expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
      error,
      'File download failed',
    );
  });
});
