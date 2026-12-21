import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { proposalExpertContractsPartialUpdate } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { RecordSignatureDialog, signatureBody } from './RecordSignatureDialog';
import { notInFuture } from './signatureDates';

const row = (values: any = {}) =>
  ({
    user_uuid: 'u1',
    user_full_name: 'Rita Reviewer',
    user_email: 'rita@example.com',
    round_uuid: 'round-1',
    round_name: 'Cut-off 1',
    assignments: [],
    contract_state: 'sent',
    pending: true,
    contract_uuid: 'contract-1',
    contract_round_uuid: 'round-1',
    expert_signed_on: '2026-12-01',
    ju_signed_on: null,
    signed_on: null,
    reference: null,
    ...values,
  }) as any;

describe('notInFuture', () => {
  it('refuses a date after today, and takes today or earlier', () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(notInFuture(tomorrow)).toBe(
      'A signature date cannot be in the future.',
    );
    expect(notInFuture(new Date())).toBeUndefined();
    expect(notInFuture('2026-01-01')).toBeUndefined();
    expect(notInFuture(null)).toBeUndefined();
  });
});

describe('RecordSignatureDialog', () => {
  it('names the round its contract covers, and saves both dates', async () => {
    vi.mocked(proposalExpertContractsPartialUpdate).mockResolvedValue({
      data: {},
    } as any);
    const refetch = vi.fn();
    renderWithProviders(
      <RecordSignatureDialog resolve={{ row: row(), refetch }} />,
    );
    expect(
      screen.getByText(/The contract of Rita Reviewer for Cut-off 1/),
    ).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(proposalExpertContractsPartialUpdate).toHaveBeenCalledWith({
        path: { uuid: 'contract-1' },
        body: { expert_signed_on: '2026-12-01', ju_signed_on: null },
      }),
    );
  });

  it('says a contract for the whole call opens every round', () => {
    renderWithProviders(
      <RecordSignatureDialog
        resolve={{ row: row({ contract_round_uuid: null }), refetch: vi.fn() }}
      />,
    );
    expect(screen.getByText(/for the whole call/)).toBeInTheDocument();
    expect(screen.getByText(/in every round/)).toBeInTheDocument();
  });

  it('sends only the two signature dates', () => {
    expect(
      signatureBody({ expert_signed_on: '2026-12-01', ju_signed_on: null }),
    ).toEqual({ expert_signed_on: '2026-12-01', ju_signed_on: null });
  });
});
