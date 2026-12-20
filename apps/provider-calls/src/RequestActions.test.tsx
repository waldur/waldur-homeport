import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AcceptOfferingRequestDialog } from 'waldur-proposals';
import { ModalService } from 'waldur-ui';

import { RequestActions } from './RequestActions';

vi.mock('./permissions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./permissions')>()),
  useGrants: () => ({ data: undefined }),
  can: () => true,
}));

const row = {
  uuid: 'request-1',
  state: 'requested',
  offering_uuid: 'offering-1',
  offering_name: 'HPC cluster',
  call_name: 'Spring call',
} as any;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>
    {children}
  </QueryClientProvider>
);

describe('RequestActions', () => {
  beforeEach(() => {
    vi.mocked(ModalService.open).mockClear();
  });

  it('accepts through the dialog that sets out what accepting commits to', async () => {
    const user = userEvent.setup();
    render(<RequestActions row={row} />, { wrapper });
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Accept' }));
    expect(ModalService.open).toHaveBeenCalledWith(
      AcceptOfferingRequestDialog,
      expect.objectContaining({
        resolve: expect.objectContaining({ row }),
      }),
    );
  });

  it('offers nothing for a request already answered', () => {
    render(<RequestActions row={{ ...row, state: 'accepted' }} />, {
      wrapper,
    });
    expect(screen.queryByRole('button', { name: 'Actions' })).toBeNull();
  });
});
