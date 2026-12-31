import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { configureApiClient } from 'waldur-api-client';
import { get } from 'waldur-auth-core';

import { AttachmentsList } from './AttachmentsList';

vi.mock('waldur-auth-core', async (original) => ({
  ...(await original<typeof import('waldur-auth-core')>()),
  get: vi.fn(),
}));

describe('AttachmentsList', () => {
  const attachment = {
    name: 'guide.pdf',
    file: 'http://example.com/api/media/abc/',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    configureApiClient({ apiEndpoint: 'http://localhost:8080/' });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });

  it('downloads template files through the authenticated client', async () => {
    const user = userEvent.setup();
    vi.mocked(get).mockResolvedValue(new Blob(['x']) as any);

    render(<AttachmentsList attachments={[attachment]} />);

    // A plain link would open the media URL without the API token.
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /guide\.pdf/ }));

    expect(get).toHaveBeenCalledWith(attachment.file, undefined);
  });

  it('does not submit the surrounding form', async () => {
    const user = userEvent.setup();
    vi.mocked(get).mockResolvedValue(new Blob(['x']) as any);
    const onSubmit = vi.fn((event) => event.preventDefault());

    render(
      <form onSubmit={onSubmit}>
        <AttachmentsList attachments={[attachment]} />
      </form>,
    );
    await user.click(screen.getByRole('button', { name: /guide\.pdf/ }));

    expect(onSubmit).not.toHaveBeenCalled();
  });
});
