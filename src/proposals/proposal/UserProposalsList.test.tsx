import { act, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { combineReducers, legacy_createStore as createStore } from 'redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsFacetsList,
  proposalProposalsList,
} from 'waldur-js-client';

import { DrawerProvider } from '@/drawer/DrawerContext';
import { fetchListGotoPage, setFilter, setFilterQuery } from '@/table/actions';
import { tablesReducer } from '@/table/store';
import { renderWithProviders } from '@/test/harness';

import { UserProposalsList } from './UserProposalsList';

// waldur-js-client is mocked for every test (test/mocks/modal.js), the
// router too (test/mocks/router.js).

const TABLE = 'MyProposalsList';

const makeStore = () =>
  createStore(
    combineReducers({
      tables: tablesReducer,
      workspace: (state = { user: { uuid: 'u1' } }) => state,
    }),
  );

const listQueries = () =>
  vi.mocked(proposalProposalsList).mock.calls.map(([options]) => options.query);

// Lets the effects and the requests of a change run out.
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 300)));

const renderList = async (store = makeStore()) => {
  renderWithProviders(
    <Provider store={store}>
      <DrawerProvider>
        <UserProposalsList />
      </DrawerProvider>
    </Provider>,
  );
  await settle();
  return store;
};

describe('UserProposalsList', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsList).mockReset();
    // Facets are a request of their own, not the list's.
    vi.mocked(proposalProposalsFacetsList).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    vi.mocked(proposalProposalsList).mockResolvedValue({
      data: [],
      response: new Response('[]', { headers: { 'x-result-count': '50' } }),
    } as any);
    window.history.replaceState(null, '', '/proposals/');
  });

  it('fetches the list once when it opens, with its default filter and order', async () => {
    await renderList();
    expect(listQueries()).toHaveLength(1);
    expect(listQueries()[0]).toMatchObject({
      involved: true,
      state: ['draft', 'submitted', 'in_review', 'accepted'],
      o: '-created',
    });
  });

  it('shows a proposal with a request for changes open as such', async () => {
    const rows = [
      {
        uuid: 'p1',
        name: 'Sent back',
        call_name: 'Call',
        round: { cutoff_time: null },
        state: 'in_review',
        open_change_requests: [{ uuid: 'r1' }],
      },
      {
        uuid: 'p2',
        name: 'Under review',
        call_name: 'Call',
        round: { cutoff_time: null },
        state: 'in_review',
        open_change_requests: [],
      },
    ];
    // As the API does, return only the fields asked for.
    vi.mocked(proposalProposalsList).mockImplementation((({ query }) =>
      Promise.resolve({
        data: rows.map((row) =>
          Object.fromEntries(
            Object.entries(row).filter(([key]) => query.field.includes(key)),
          ),
        ),
        response: new Response('[]', {
          headers: {
            'content-type': 'application/json',
            'x-result-count': '2',
          },
        }),
      })) as any);
    await renderList();
    const row = (name: string) =>
      screen.getByRole('row', { name: new RegExp(name) });
    expect(
      within(row('Sent back')).getByText('Changes requested'),
    ).toBeInTheDocument();
    expect(
      within(row('Under review')).getByText('In review'),
    ).toBeInTheDocument();
  });

  it('fetches once for a new filter', async () => {
    const store = await renderList();
    act(() => {
      store.dispatch(
        setFilter(TABLE, {
          name: 'state',
          value: [{ value: 'draft', label: 'Draft' }],
          label: null,
          component: null,
        }),
      );
    });
    await settle();
    expect(listQueries()).toHaveLength(2);
    expect(listQueries()[1]).toMatchObject({ state: ['draft'] });
  });

  it('fetches once for another page', async () => {
    const store = await renderList();
    act(() => {
      store.dispatch(fetchListGotoPage(TABLE, 2));
    });
    await settle();
    expect(listQueries()).toHaveLength(2);
    expect(listQueries()[1]).toMatchObject({ page: 2 });
  });

  it('fetches once for a search, with the search', async () => {
    const store = await renderList();
    act(() => {
      store.dispatch(setFilterQuery(TABLE, 'abc'));
    });
    await settle();
    expect(listQueries()).toHaveLength(2);
    expect(listQueries()[1]).toMatchObject({ page: 1, name: 'abc' });
  });

  it('fetches page 1 once for a search from another page', async () => {
    const store = await renderList();
    act(() => {
      store.dispatch(fetchListGotoPage(TABLE, 3));
    });
    await settle();
    act(() => {
      store.dispatch(setFilterQuery(TABLE, 'abc'));
    });
    await settle();
    expect(listQueries()).toHaveLength(3);
    expect(listQueries()[1]).toMatchObject({ page: 3 });
    expect(listQueries()[2]).toMatchObject({ page: 1, name: 'abc' });
  });

  it('keeps the page and fetches nothing for an empty search on an unsearched table', async () => {
    const store = await renderList();
    act(() => {
      store.dispatch(fetchListGotoPage(TABLE, 3));
    });
    await settle();
    act(() => {
      store.dispatch(setFilterQuery(TABLE, ''));
    });
    await settle();
    expect(listQueries()).toHaveLength(2);
    expect(listQueries()[1]).toMatchObject({ page: 3 });
  });

  it('fetches once without the search when it is cleared', async () => {
    const store = await renderList();
    act(() => {
      store.dispatch(setFilterQuery(TABLE, 'abc'));
    });
    await settle();
    act(() => {
      store.dispatch(setFilterQuery(TABLE, ''));
    });
    await settle();
    expect(listQueries()).toHaveLength(3);
    expect(listQueries()[2]).toMatchObject({ page: 1 });
    expect(listQueries()[2]).not.toHaveProperty('name');
  });

  it('fetches once when it opens with a search', async () => {
    const store = makeStore();
    store.dispatch(setFilterQuery(TABLE, 'abc'));
    await renderList(store);
    expect(listQueries()).toHaveLength(1);
    expect(listQueries()[0]).toMatchObject({ page: 1, name: 'abc' });
  });
});
