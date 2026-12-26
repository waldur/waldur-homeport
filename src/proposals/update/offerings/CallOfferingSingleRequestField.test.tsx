import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsOfferingSingleRequestPerProposal } from 'waldur-js-client';

vi.unmock('@/modal/actions');
vi.unmock('../../../../packages/ui/src/Dialog/modalContext');

import { PropertyList } from 'waldur-ui';

import { ModalProvider } from '@/modal/ModalContext';
import { ModalRoot } from '@/modal/ModalRoot';
import { renderWithProviders } from '@/test/harness';

import { CallOfferingSingleRequestField } from './CallOfferingSingleRequestField';

const renderField = (readOnlyReason?: string) =>
  renderWithProviders(
    <ModalProvider>
      <PropertyList>
        <CallOfferingSingleRequestField
          offering={{ uuid: 'ro-1', single_request_per_proposal: false } as any}
          call={{ uuid: 'call-1' }}
          refetch={vi.fn()}
          readOnlyReason={readOnlyReason}
        />
      </PropertyList>
      <ModalRoot />
    </ModalProvider>,
  );

describe('CallOfferingSingleRequestField', () => {
  beforeEach(() => {
    vi.mocked(proposalProtectedCallsOfferingSingleRequestPerProposal)
      .mockReset()
      .mockResolvedValue({ data: {} } as any);
  });

  it('limits the offering to one request per proposal', async () => {
    renderField();
    await userEvent.click(screen.getByRole('button'));
    await userEvent.click(await screen.findByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(
        proposalProtectedCallsOfferingSingleRequestPerProposal,
      ).toHaveBeenCalledWith({
        path: { uuid: 'call-1', obj_uuid: 'ro-1' },
        body: { single_request_per_proposal: true },
      }),
    );
  });

  it('is fixed where the call is read-only', () => {
    renderField('Archived');
    expect(screen.getByRole('button')).toBeDisabled();
  });
});
