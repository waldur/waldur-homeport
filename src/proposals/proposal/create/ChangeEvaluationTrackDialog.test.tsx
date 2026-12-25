import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { proposalProposalsSetEvaluationTrack } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ChangeEvaluationTrackDialog } from './ChangeEvaluationTrackDialog';

it('moves the proposal to another track, with a reason', async () => {
  vi.mocked(proposalProposalsSetEvaluationTrack).mockResolvedValue({
    data: {},
  } as any);
  renderWithProviders(
    <ChangeEvaluationTrackDialog
      resolve={{
        proposal: { uuid: 'p1', evaluation_track: 'standard' } as any,
        tracks: [
          { key: 'standard', name: 'Standard' },
          { key: 'priority', name: 'EU priority' },
        ],
      }}
    />,
  );
  const user = userEvent.setup();
  const submit = () => screen.getByRole('button', { name: /Change track/ });
  expect(submit()).toBeDisabled();
  await user.click(screen.getByRole('combobox'));
  await user.click(await screen.findByRole('option', { name: 'EU priority' }));
  await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'Misread.');
  await user.click(submit());
  await waitFor(() =>
    expect(proposalProposalsSetEvaluationTrack).toHaveBeenCalledWith({
      path: { uuid: 'p1' },
      body: { track: 'priority', reason: 'Misread.' },
    }),
  );
});
