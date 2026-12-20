import { screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { combineReducers, legacy_createStore as createStore } from 'redux';
import { expect, it, vi } from 'vitest';
import {
  proposalProposalsFacetsList,
  proposalProposalsList,
} from 'waldur-js-client';

import { DrawerProvider } from '@/drawer/DrawerContext';
import { tablesReducer } from '@/table/store';
import { renderWithProviders } from '@/test/harness';

import { AdminProposalsList } from './AdminProposalsList';

it('shows staff a proposal with a request for changes open as such', async () => {
  const proposal = {
    uuid: 'p1',
    name: 'Sent back',
    state: 'in_review',
    open_change_requests: [{ uuid: 'r1' }],
    round: { cutoff_time: null },
  };
  vi.mocked(proposalProposalsFacetsList).mockReturnValue(
    new Promise(() => undefined) as any,
  );
  // As the API does, return only the fields asked for.
  vi.mocked(proposalProposalsList).mockImplementation((({ query }) =>
    Promise.resolve({
      data: [
        Object.fromEntries(
          Object.entries(proposal).filter(([key]) => query.field.includes(key)),
        ),
      ],
      response: new Response('[]', {
        headers: { 'content-type': 'application/json', 'x-result-count': '1' },
      }),
    })) as any);
  const store = createStore(
    combineReducers({
      tables: tablesReducer,
      workspace: (state = { user: { uuid: 'u1', is_staff: true } }) => state,
    }),
  );

  renderWithProviders(
    <Provider store={store}>
      <DrawerProvider>
        <AdminProposalsList />
      </DrawerProvider>
    </Provider>,
  );

  expect(await screen.findByText('Sent back')).toBeInTheDocument();
  expect(screen.getByText('Changes requested')).toBeInTheDocument();
});
