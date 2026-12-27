import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsWorkflowStatesList } from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { ActionsMenu } from '@/table/ActionsDropdown';
import { renderWithProviders } from '@/test/harness';

import { ChangeEvaluationTrackAction } from './ChangeEvaluationTrackAction';

const openDialog = vi.fn();
const refetch = vi.fn();
const row = { uuid: 'p1', evaluation_track: 'standard' } as any;
const tracks = [
  { key: 'standard', name: 'Standard' },
  { key: 'eu', name: 'EU funding priority' },
];

const answer = (changeable: boolean) =>
  vi.mocked(proposalProposalsWorkflowStatesList).mockResolvedValue({
    data: [
      { uuid: 's1', evaluation_tracks: [], evaluation_track_changeable: false },
      {
        uuid: 's2',
        evaluation_tracks: tracks,
        evaluation_track_changeable: changeable,
      },
    ],
  } as any);

const render = (archived?: string) =>
  renderWithProviders(
    <ActionsMenu>
      <ChangeEvaluationTrackAction
        row={row}
        refetch={refetch}
        archived={archived}
      />
    </ActionsMenu>,
  );
const openMenu = () => userEvent.setup().click(screen.getByRole('button'));
const findItem = () =>
  screen.findByRole('menuitem', { name: /Change evaluation track/ });

describe('ChangeEvaluationTrackAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useModal).mockReturnValue({ openDialog } as any);
  });

  it('asks for the steps once the menu opens, and opens the dialog', async () => {
    answer(true);
    render();
    expect(proposalProposalsWorkflowStatesList).not.toHaveBeenCalled();
    await openMenu();
    const item = await findItem();
    await waitFor(() =>
      expect(item).not.toHaveAttribute('aria-disabled', 'true'),
    );
    expect(proposalProposalsWorkflowStatesList).toHaveBeenCalledTimes(1);
    await userEvent.setup().click(item);
    expect(openDialog).toHaveBeenCalledWith(expect.anything(), {
      resolve: { proposal: row, tracks, refetch },
    });
  });

  it('says why the track can no longer change', async () => {
    answer(false);
    render();
    await openMenu();
    expect(
      await screen.findByText(/The track can change only until/),
    ).toBeInTheDocument();
    expect(await findItem()).toHaveAttribute('aria-disabled', 'true');
  });

  it('is greyed out when the steps cannot be read', async () => {
    vi.mocked(proposalProposalsWorkflowStatesList).mockRejectedValue(
      new Error('refused'),
    );
    render();
    await openMenu();
    expect(
      await screen.findByText('Unable to load the evaluation tracks.'),
    ).toBeInTheDocument();
    expect(await findItem()).toHaveAttribute('aria-disabled', 'true');
  });

  it('gives the archived reason without asking for the steps', async () => {
    render('The call is archived.');
    await openMenu();
    expect(
      await screen.findByText('The call is archived.'),
    ).toBeInTheDocument();
    expect(await findItem()).toHaveAttribute('aria-disabled', 'true');
    expect(proposalProposalsWorkflowStatesList).not.toHaveBeenCalled();
  });
});
