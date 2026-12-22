import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsOfferingRounds } from 'waldur-js-client';

vi.unmock('@/modal/actions');
vi.unmock('../../../../packages/ui/src/Dialog/modalContext');

import { PropertyList } from 'waldur-ui';

import { ModalProvider } from '@/modal/ModalContext';
import { ModalRoot } from '@/modal/ModalRoot';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import {
  CallOfferingRoundsField,
  formatOfferingRounds,
} from './CallOfferingRoundsField';

const call = {
  uuid: 'call-1',
  rounds: [
    { uuid: 'round-1', name: 'Spring round' },
    { uuid: 'round-2', name: 'Autumn round' },
  ],
} as any;

const renderField = (rounds: string[], readOnlyReason?: string) => {
  const refetch = vi.fn();
  renderWithProviders(
    <ModalProvider>
      <PropertyList>
        <CallOfferingRoundsField
          offering={{ uuid: 'ro-1', rounds } as any}
          call={call}
          refetch={refetch}
          readOnlyReason={readOnlyReason}
        />
      </PropertyList>
      <ModalRoot />
    </ModalProvider>,
  );
  return refetch;
};

describe('formatOfferingRounds', () => {
  it('names the rounds, or says every round is open', () => {
    expect(formatOfferingRounds({ rounds: [] }, call)).toBe('All rounds');
    expect(formatOfferingRounds({ rounds: ['round-2'] }, call)).toBe(
      'Autumn round',
    );
    expect(formatOfferingRounds({ rounds: ['round-2', 'round-1'] }, call)).toBe(
      'Spring round, Autumn round',
    );
  });
});

describe('CallOfferingRoundsField', () => {
  beforeEach(() => {
    vi.mocked(proposalProtectedCallsOfferingRounds)
      .mockReset()
      .mockResolvedValue({ data: {} } as any);
  });

  it('limits the offering to the chosen round', async () => {
    const user = userEvent.setup();
    const refetch = renderField([]);
    await user.click(screen.getByRole('button'));
    await user.click(await screen.findByRole('combobox'));
    await user.click(await screen.findByText('Autumn round'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(proposalProtectedCallsOfferingRounds).toHaveBeenCalledWith({
        path: { uuid: 'call-1', obj_uuid: 'ro-1' },
        body: { rounds: ['round-2'] },
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('opens it to every round again when cleared', async () => {
    const user = userEvent.setup();
    renderField(['round-1']);
    await user.click(screen.getByRole('button'));
    await user.click(await screen.findByRole('combobox'));
    await user.keyboard('{Backspace}');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(proposalProtectedCallsOfferingRounds).toHaveBeenCalledWith({
        path: { uuid: 'call-1', obj_uuid: 'ro-1' },
        body: { rounds: [] },
      }),
    );
  });

  it('cannot be edited while the offering is read-only', () => {
    renderField([], 'The call is archived.');
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('reports a refused update and keeps the rounds as they were', async () => {
    const error = {
      response: { status: 400, data: { rounds: ['Unknown round.'] } },
    };
    // react-final-form re-throws the rejected submit; onError has already
    // run by then, which is what the user sees.
    const swallow = () => {};
    process.on('unhandledRejection', swallow);
    try {
      vi.mocked(proposalProtectedCallsOfferingRounds).mockRejectedValue(
        error as any,
      );
      const user = userEvent.setup();
      const refetch = renderField([]);
      await user.click(screen.getByRole('button'));
      await user.click(await screen.findByRole('combobox'));
      await user.click(await screen.findByText('Autumn round'));
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
      await waitFor(() =>
        expect(useNotify().showErrorResponse).toHaveBeenCalledWith(
          error,
          'Unable to update rounds.',
        ),
      );
      expect(refetch).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', swallow);
    }
  });
});
