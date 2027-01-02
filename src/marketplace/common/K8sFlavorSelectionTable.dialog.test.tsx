import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, Form } from 'react-final-form';
import { Provider } from 'react-redux';
import { combineReducers, createStore } from 'redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ModalProvider, ModalRoot, ModalService } from 'waldur-ui';

import { tablesReducer } from '@/table/store';
import { renderWithProviders } from '@/test/harness';

import { K8sFlavorSelectionTable } from './K8sFlavorSelectionTable';

vi.unmock('@/modal/actions');
vi.unmock('../../../packages/ui/src/Dialog/modalContext');

const FLAVORS = ['medium', 'large'].map((name) => ({
  name,
  cores: 8,
  ram: 32768,
  disk: 20480,
  sites: [{ offering_uuid: 'tallinn', flavor_uuid: `tallinn-${name}` }],
}));

const onSubmit = vi.fn();

const RequestDialog = () => (
  <Form
    onSubmit={onSubmit}
    render={({ handleSubmit }) => (
      <form onSubmit={handleSubmit}>
        <Field name="name" component="input" aria-label="Cluster name" />
        <Field name="flavor">
          {({ input }) => (
            <K8sFlavorSelectionTable
              offeringUuid="tallinn"
              selectedFlavor={input.value || undefined}
              onFlavorSelect={input.onChange}
              nodeGroupType="worker"
              datacenterName="Datacenter 1"
              commonFlavors={{ key: 'k8s', flavors: FLAVORS }}
            />
          )}
        </Field>
        <button type="submit">Request</button>
      </form>
    )}
  />
);

/** The options form in the app's one dialog, with a name typed in. */
const openPicker = async () => {
  const user = userEvent.setup();
  renderWithProviders(
    <Provider store={createStore(combineReducers({ tables: tablesReducer }))}>
      <ModalProvider>
        <ModalRoot />
      </ModalProvider>
    </Provider>,
  );
  act(() => ModalService.open(RequestDialog, { title: 'Request' }));
  await user.type(await screen.findByLabelText('Cluster name'), 'atlas');
  await user.click(screen.getByRole('button', { name: /Select\.\.\./ }));
  const picker = await screen.findByRole('dialog', {
    name: /Select OpenStack flavor/,
  });
  await within(picker).findByText('large');
  return { user, picker };
};

const expectRequestKept = async () => {
  await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1));
  expect(screen.getByLabelText('Cluster name')).toHaveValue('atlas');
  expect(onSubmit).not.toHaveBeenCalled();
};

describe('K8sFlavorSelectionTable in a form in a dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('puts the chosen flavor in the form and submits only the picker', async () => {
    const { user, picker } = await openPicker();
    await user.click(within(picker).getAllByRole('radio')[1]);
    await user.click(
      within(picker).getByRole('button', { name: 'Select flavor' }),
    );

    await expectRequestKept();
    expect(screen.getByRole('button', { name: /large/ })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Request' }));
    expect(onSubmit.mock.calls[0][0]).toEqual({
      name: 'atlas',
      flavor: {
        uuid: 'tallinn-large',
        name: 'large',
        vcpus: 8,
        ram: 32768,
        disk: 20480,
      },
    });
  });

  it.each(['Cancel', 'Close', 'Escape'])(
    'closes only the picker with %s',
    async (how) => {
      const { user, picker } = await openPicker();
      if (how === 'Escape') await user.keyboard('{Escape}');
      else await user.click(within(picker).getByRole('button', { name: how }));

      await expectRequestKept();
      expect(
        screen.getByRole('button', { name: /Select\.\.\./ }),
      ).toBeInTheDocument();
    },
  );
});
