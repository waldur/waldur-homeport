import { renderWithProviders } from '@/test/harness';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsCreate } from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';

import { CreateProposalDialog } from './CreateProposalDialog';

const onCreated = vi.fn();

const renderDialog = (resolve: Record<string, unknown> = {}) =>
  renderWithProviders(
    <CreateProposalDialog
      resolve={
        {
          round: { uuid: 'round-uuid', name: 'Round 1' },
          call: { uuid: 'call-uuid', name: 'Test Call' },
          config: {},
          onCreated,
          ...resolve,
        } as any
      }
    />,
  );

describe('CreateProposalDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProposalsCreate).mockResolvedValue({
      data: { uuid: 'new-proposal-uuid' },
    } as any);
  });

  it('hands the new proposal to the frontend that opened it', async () => {
    renderDialog();
    await userEvent.type(screen.getByLabelText('Name'), 'Quantum sim');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(onCreated).toHaveBeenCalledWith('new-proposal-uuid'),
    );
  });

  it.each([
    [true, 'Unable to create the proposal.'],
    [false, 'Unable to create the access request.'],
  ])(
    'says why the backend refused it (call vocabulary: %s)',
    async (callVocabulary, message) => {
      const refusal = new Error('You are not eligible');
      vi.mocked(proposalProposalsCreate).mockRejectedValue(refusal);
      renderDialog({ callVocabulary });
      await userEvent.type(screen.getByLabelText('Name'), 'Quantum sim');
      await userEvent.click(screen.getByRole('button', { name: 'Create' }));
      await waitFor(() =>
        expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
          refusal,
          message,
        ),
      );
      expect(onCreated).not.toHaveBeenCalled();
      expect(screen.getByLabelText('Name')).toHaveValue('Quantum sim');
    },
  );

  it('holds the name to the project-name pattern of the deployment', async () => {
    renderDialog({
      config: {
        plugins: {
          WALDUR_CORE: {
            PROJECT_NAME_REGEX: '[a-z]+',
            PROJECT_NAME_REGEX_ERROR_MESSAGE: 'Small letters only',
          },
        },
      },
    });
    const create = screen.getByRole('button', { name: 'Create' });
    await userEvent.type(screen.getByLabelText('Name'), 'Quantum');
    expect(create).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Name'));
    await userEvent.type(screen.getByLabelText('Name'), 'quantum');
    expect(create).toBeEnabled();
  });

  it('names no call where the deployment hides calls', () => {
    renderDialog({ callVocabulary: false });
    expect(screen.getByText('Request access')).toBeInTheDocument();
    expect(screen.queryByText('Test Call')).not.toBeInTheDocument();
    expect(screen.queryByText('Round 1')).not.toBeInTheDocument();
  });

  it('shows what the frontend adds above the form', () => {
    renderDialog({ notice: 'You already have this offering' });
    expect(
      screen.getByText('You already have this offering'),
    ).toBeInTheDocument();
  });
});
