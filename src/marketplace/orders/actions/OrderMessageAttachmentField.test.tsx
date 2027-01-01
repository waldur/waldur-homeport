import '@testing-library/jest-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceOrdersSetConsumerInfo,
  marketplaceOrdersSetProviderInfo,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { SetConsumerInfoDialog } from './SetConsumerInfoDialog';
import { SetProviderInfoDialog } from './SetProviderInfoDialog';

const pdf = new File(['%PDF-1.4'], 'new.pdf', { type: 'application/pdf' });

describe.each([
  {
    who: 'customer',
    Dialog: SetConsumerInfoDialog,
    send: marketplaceOrdersSetConsumerInfo,
    field: 'consumer_message_attachment',
  },
  {
    who: 'provider',
    Dialog: SetProviderInfoDialog,
    send: marketplaceOrdersSetProviderInfo,
    field: 'provider_message_attachment',
  },
])("The attachment of a $who's order message", ({ Dialog, send, field }) => {
  const renderDialog = () =>
    renderWithProviders(
      <Dialog
        resolve={{
          order: {
            uuid: 'order-1',
            [field]: 'https://waldur.example.com/api/media/0a1b2c/',
          } as any,
        }}
      />,
    );
  const pick = () =>
    userEvent.upload(screen.getByLabelText('Upload files'), pdf);
  const remove = () =>
    userEvent.click(screen.getByRole('button', { name: 'Delete attachment' }));
  const sent = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(send).toHaveBeenCalled());
    return vi.mocked(send).mock.calls[0][0].body[field];
  };

  beforeEach(() => {
    vi.mocked(send).mockReset();
    vi.mocked(send).mockResolvedValue({} as any);
  });

  it('names the file sent earlier and keeps it when it is not touched', async () => {
    renderDialog();
    expect(screen.getByText('PDF file')).toBeInTheDocument();
    expect(await sent()).toBeUndefined();
  });

  it('removes the file sent earlier', async () => {
    renderDialog();
    await remove();
    expect(screen.queryByText('PDF file')).not.toBeInTheDocument();
    expect(await sent()).toBe('');
  });

  it('sends a picked file in its place', async () => {
    renderDialog();
    await pick();
    expect(await screen.findByText('new.pdf')).toBeInTheDocument();
    expect(screen.queryByText('PDF file')).not.toBeInTheDocument();
    expect(await sent()).toBe(pdf);
  });

  it('brings the earlier file back when the picked one is removed', async () => {
    renderDialog();
    await pick();
    await screen.findByText('new.pdf');
    await remove();
    expect(screen.getByText('PDF file')).toBeInTheDocument();
    expect(await sent()).toBeUndefined();
  });
});
