import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { proposalProposalsExtendContribution } from 'waldur-js-client';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ExtendContributionDialog } from './ExtendContributionDialog';

it('sends the new deadline of the one contribution', async () => {
  const extend = vi
    .mocked(proposalProposalsExtendContribution)
    .mockResolvedValue({ data: {} } as any);
  const refetch = vi.fn();
  renderWithProviders(
    <ExtendContributionDialog
      resolve={{
        proposal: { uuid: 'p1' },
        contribution: {
          uuid: 'c1',
          due_at: '2099-01-10T12:00:00Z',
          step_deadline: '2099-01-10T12:00:00Z',
        } as any,
        title: 'Ann Smith',
        refetch,
      }}
    />,
  );
  const user = userEvent.setup();
  expect(screen.getByText('Ann Smith')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await user.type(
    screen.getByPlaceholderText('Select date and time...'),
    '2099-01-20 10:00',
  );
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() =>
    expect(extend).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { uuid: 'p1' },
        body: {
          contribution_uuid: 'c1',
          due_at: new Date(2099, 0, 20, 10, 0).toISOString(),
        },
      }),
    ),
  );
  await waitFor(() => expect(refetch).toHaveBeenCalled());
});

it('shows the reason the backend refuses the extension', async () => {
  const error = {
    response: { status: 400 },
    data: { due_at: ['The contribution is already due then.'] },
  };
  vi.mocked(proposalProposalsExtendContribution).mockRejectedValue(error);
  const refetch = vi.fn();
  renderWithProviders(
    <ExtendContributionDialog
      resolve={{
        proposal: { uuid: 'p1' },
        contribution: {
          uuid: 'c1',
          due_at: '2099-01-10T12:00:00Z',
          step_deadline: '2099-01-10T12:00:00Z',
        } as any,
        title: 'Ann Smith',
        refetch,
      }}
    />,
  );
  const user = userEvent.setup();
  await user.type(
    screen.getByPlaceholderText('Select date and time...'),
    '2099-01-20 10:00',
  );
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() =>
    expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
      error,
      'Failed to extend deadline.',
    ),
  );
  expect(refetch).not.toHaveBeenCalled();
});
