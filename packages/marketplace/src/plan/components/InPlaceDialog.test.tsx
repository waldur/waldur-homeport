import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';
import { ModalProvider, ModalRoot, ModalService } from 'waldur-ui';

import { PlanCurrencyProvider } from '../planCurrency';
import { Component } from '../types';

import { PlanDescriptionButton } from './PlanDescriptionButton';
import { UsageComponentRow } from './UsageComponentRow';

vi.unmock('../../../../ui/src/Dialog/modalContext');

const usage = {
  type: 'cpu_hours',
  name: 'CPU hours',
  measured_unit: 'hour',
  amount: 0,
  price: 2,
  limit_amount: null,
} as Component;

const onSubmit = vi.fn();

const RequestDialog = () => (
  <Form
    onSubmit={onSubmit}
    initialValues={{ plan: { description: '<p>Nights only</p>' } }}
    render={({ handleSubmit }) => (
      <form onSubmit={handleSubmit}>
        <Field name="amount" component="input" aria-label="Amount" />
        <PlanDescriptionButton />
        <PlanCurrencyProvider value="EUR">
          <UsageComponentRow offeringComponent={usage} />
        </PlanCurrencyProvider>
      </form>
    )}
  />
);

/** A form in the app's one dialog slot, with an amount typed in. */
const openRequest = async () => {
  const user = userEvent.setup();
  render(
    <ModalProvider>
      <ModalRoot />
    </ModalProvider>,
  );
  act(() => ModalService.open(RequestDialog, { title: 'Request' }));
  await user.type(await screen.findByLabelText('Amount'), '500');
  return user;
};

const expectRequestKept = async (button: string) => {
  await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
  expect(screen.getByLabelText('Amount')).toHaveValue('500');
  await waitFor(() =>
    expect(screen.getByRole('button', { name: button })).toHaveFocus(),
  );
  expect(onSubmit).not.toHaveBeenCalled();
};

describe('a dialog opened from a form in a dialog', () => {
  it.each(['Ok', 'Close', 'Escape'])(
    "keeps the form when the plan's description is closed with %s",
    async (how) => {
      const user = await openRequest();
      await user.click(screen.getByRole('button', { name: 'View details' }));
      const dialog = await screen.findByRole('dialog', {
        name: 'Plan description',
      });
      expect(within(dialog).getByText('Nights only')).toBeInTheDocument();

      if (how === 'Escape') await user.keyboard('{Escape}');
      else await user.click(within(dialog).getByRole('button', { name: how }));

      await expectRequestKept('View details');
    },
  );

  it('keeps the form while a price is calculated', async () => {
    const user = await openRequest();
    await user.click(screen.getByRole('button', { name: 'Calculate price' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Estimate usage of CPU hours',
    });
    const quantity = within(dialog).getByRole('spinbutton');
    await user.clear(quantity);
    await user.type(quantity, '3{Enter}');
    expect(within(dialog).getByText(/6\.00/)).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await expectRequestKept('Calculate price');
  });
});
