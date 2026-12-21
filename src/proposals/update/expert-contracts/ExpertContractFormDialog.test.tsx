import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  proposalExpertContractsCreate,
  proposalExpertContractsPartialUpdate,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import {
  expertContractBody,
  ExpertContractFormDialog,
  getContractRoundOptions,
  WHOLE_CALL,
} from './ExpertContractFormDialog';

vi.mock('@/customer/team/utils', () => ({
  usersAutocomplete: vi.fn((query: string) =>
    Promise.resolve({
      options: query?.startsWith('expert')
        ? [{ uuid: 'expert-uuid', full_name: 'Expert Example' }]
        : [],
      hasMore: false,
    }),
  ),
}));

const call = {
  uuid: 'call-uuid',
  rounds: [
    { uuid: 'round-2', name: 'Cut-off 2', start_time: '2027-03-01' },
    { uuid: 'round-1', name: 'Cut-off 1', start_time: '2026-12-01' },
  ],
} as any;

describe('expertContractBody', () => {
  it('saves a whole-call contract without a round, and an unsigned one without a date', () => {
    expect(
      expertContractBody({
        user: { uuid: 'u' },
        round: WHOLE_CALL,
        reference: ' EHPC-1 ',
      }),
    ).toEqual({
      round: null,
      expert_signed_on: null,
      ju_signed_on: null,
      reference: 'EHPC-1',
      notes: '',
    });
  });

  it("saves the round and each party's signing date", () => {
    expect(
      expertContractBody({
        user: { uuid: 'u' },
        round: 'round-1',
        expert_signed_on: '2026-12-01',
        ju_signed_on: '2026-12-03',
        notes: 'Countersigned',
      }),
    ).toEqual({
      round: 'round-1',
      expert_signed_on: '2026-12-01',
      ju_signed_on: '2026-12-03',
      reference: '',
      notes: 'Countersigned',
    });
  });
});

describe('getContractRoundOptions', () => {
  it('offers the whole call first, then the rounds as they start', () => {
    expect(getContractRoundOptions(call).map((o) => o.label)).toEqual([
      'Whole call',
      'Cut-off 1',
      'Cut-off 2',
    ]);
  });
});

describe('ExpertContractFormDialog', () => {
  it('records a contract for the expert and round it was asked for', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalExpertContractsCreate).mockResolvedValueOnce({} as any);
    renderWithProviders(
      <ExpertContractFormDialog
        resolve={{
          call,
          refetch: vi.fn(),
          initial: {
            user: { uuid: 'expert-uuid', full_name: 'Expert Example' },
            round: 'round-1',
          },
        }}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(proposalExpertContractsCreate).toHaveBeenCalledWith({
        body: expect.objectContaining({
          call: 'call-uuid',
          user: 'expert-uuid',
          round: 'round-1',
        }),
      }),
    );
  });

  it('records a contract for the whole call by default', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalExpertContractsCreate).mockResolvedValueOnce({} as any);
    const refetch = vi.fn();
    renderWithProviders(
      <ExpertContractFormDialog resolve={{ call, refetch }} />,
    );
    await user.type(screen.getAllByRole('combobox')[0], 'expert');
    await user.click(await screen.findByText('Expert Example'));
    await user.type(screen.getByLabelText(/Reference/), 'EHPC-2026-123');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(proposalExpertContractsCreate).toHaveBeenCalledWith({
        body: {
          call: 'call-uuid',
          user: 'expert-uuid',
          round: null,
          expert_signed_on: null,
          ju_signed_on: null,
          reference: 'EHPC-2026-123',
          notes: '',
        },
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('updates the terms of an existing contract, not its expert', async () => {
    const user = userEvent.setup();
    vi.mocked(proposalExpertContractsPartialUpdate).mockResolvedValueOnce(
      {} as any,
    );
    renderWithProviders(
      <ExpertContractFormDialog
        resolve={{
          call,
          refetch: vi.fn(),
          contract: {
            uuid: 'contract-1',
            user: 'expert-uuid',
            user_full_name: 'Expert Example',
            user_email: 'expert@example.com',
            round: 'round-1',
            expert_signed_on: '2026-12-01',
            ju_signed_on: null,
            signed_on: null,
            reference: 'EHPC-1',
            notes: '',
          } as any,
        }}
      />,
    );
    // Who and what a contract covers do not change: the backend refuses it.
    for (const select of screen.getAllByRole('combobox', { hidden: true })) {
      expect(select).toBeDisabled();
    }
    await user.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() =>
      expect(proposalExpertContractsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'contract-1' },
        body: {
          round: 'round-1',
          expert_signed_on: '2026-12-01',
          ju_signed_on: null,
          reference: 'EHPC-1',
          notes: '',
        },
      }),
    );
  });
});
