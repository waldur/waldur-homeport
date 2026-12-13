import { describe, it, expect } from 'vitest';

import * as actions from './actions';
import { getTableState } from './selectors';
import { tablesReducer as reducer } from './store';
import { FilterItem } from './types';

describe('Table reducer', () => {
  it('should return default state', () => {
    const state = { tables: {} };
    expect(getTableState('users')(state)).toEqual({
      loading: false,
      error: null,
      mode: 'table',
      pagination: {
        pageSize: 10,
        resultCount: 0,
        currentPage: 1,
      },
      sorting: {
        mode: undefined,
        field: null,
        loading: false,
      },
      toggled: {},
      filterPosition: 'menu',
      filtersStorage: [],
      registeredFilterNames: [],
      savedFilters: [],
      selectedSavedFilter: null,
      activeColumns: {},
      applyFilters: false,
      columnPositions: [],
      pinnedColumnKeys: [],
      selectedRows: [],
      firstFetch: true,
    });
  });

  it('should handle start action', () => {
    const state: any = reducer(
      {},
      {
        type: actions.FETCH_LIST_START,
        payload: {
          table: 'users',
        },
      },
    );
    expect(state.users.loading).toBe(true);
  });

  it('should handle done action', () => {
    const state: any = reducer(
      {},
      {
        type: actions.FETCH_LIST_DONE,
        payload: {
          table: 'users',
          resultCount: 1,
        },
      },
    );
    expect(state.users.loading).toBe(false);
    expect(state.users.error).toBe(null);
    expect(state.users.pagination.resultCount).toBe(1);
    // Rows live in React Query's cache only.
    expect(state.users).not.toHaveProperty('entities');
    expect(state.users).not.toHaveProperty('order');
  });

  // Leaf filters self-register their name so the table can tell its own filter
  // fields apart from unrelated global URL params.
  it('should register filter names and de-duplicate them', () => {
    let state: any = reducer(
      {},
      actions.registerFilterName('users', 'scope_type'),
    );
    expect(state.users.registeredFilterNames).toEqual(['scope_type']);

    state = reducer(state, actions.registerFilterName('users', 'role'));
    expect(state.users.registeredFilterNames).toEqual(['scope_type', 'role']);

    // Registering the same name again is a no-op (no duplicates).
    const before = state.users.registeredFilterNames;
    state = reducer(state, actions.registerFilterName('users', 'scope_type'));
    expect(state.users.registeredFilterNames).toBe(before);
  });

  it('should clear registered filter names on table teardown', () => {
    let state: any = reducer(
      {},
      actions.registerFilterName('users', 'scope_type'),
    );
    expect(state.users.registeredFilterNames).toEqual(['scope_type']);

    state = reducer(state, actions.clearRegisteredFilterNames('users'));
    expect(state.users.registeredFilterNames).toEqual([]);
  });

  it('should handle error action', () => {
    const state: any = reducer(
      {},
      {
        type: actions.FETCH_LIST_ERROR,
        payload: {
          table: 'users',
          error: 'Unable to fetch data.',
        },
      },
    );
    expect(state.users.loading).toBe(false);
    expect(state.users.error).toBe('Unable to fetch data.');
  });

  it('should handle goto page action', () => {
    const state: any = reducer(
      {},
      {
        type: actions.FETCH_LIST_GOTO_PAGE,
        payload: {
          table: 'users',
          page: 3,
        },
      },
    );
    expect(state.users.pagination.currentPage).toBe(3);
  });

  it('starts a new search on page 1, in the same update', () => {
    const onPage3: any = reducer({}, actions.fetchListGotoPage('users', 3));
    const searched: any = reducer(
      onPage3,
      actions.setFilterQuery('users', 'abc'),
    );
    expect(searched.users.query).toBe('abc');
    expect(searched.users.pagination.currentPage).toBe(1);
  });

  it('keeps the page when the search does not change', () => {
    const searched: any = reducer({}, actions.setFilterQuery('users', 'abc'));
    const onPage3: any = reducer(
      searched,
      actions.fetchListGotoPage('users', 3),
    );
    expect(
      reducer(onPage3, actions.setFilterQuery('users', 'abc')).users.pagination
        .currentPage,
    ).toBe(3);
    // No search yet is the same as an empty one.
    const unsearched: any = reducer({}, actions.fetchListGotoPage('users', 3));
    expect(
      reducer(unsearched, actions.setFilterQuery('users', '')).users.pagination
        .currentPage,
    ).toBe(3);
  });

  it('should handle PAGE_SIZE_UPDATE action', () => {
    const state: any = reducer(
      {},
      {
        type: actions.PAGE_SIZE_UPDATE,
        payload: {
          table: 'users',
          size: 40,
        },
      },
    );
    expect(state.users.pagination.pageSize).toBe(40);
  });

  it('should handle SORT_LIST_START action', () => {
    const expected = {
      field: 'phone_number',
      mode: 'desc',
      loading: true,
    };
    const state: any = reducer(
      {},
      {
        type: actions.SORT_LIST_START,
        payload: {
          table: 'users',
          sorting: {
            field: 'phone_number',
            mode: 'desc',
          },
        },
      },
    );
    expect(state.users.sorting).toEqual(expected);
  });

  it('should handle toggleRow action', () => {
    const state: any = reducer(
      {},
      {
        type: actions.TOGGLE_ROW,
        payload: {
          table: 'users',
          row: 10,
        },
      },
    );
    expect(state.users.toggled).toEqual({ 10: true });
  });

  describe('setFilter', () => {
    // The reducer compares the component by reference, so share one.
    const OrganizationFilter = (() => null) as FilterItem['component'];
    const filter = (value): FilterItem => ({
      name: 'organization',
      label: 'Organization',
      value,
      component: OrganizationFilter,
    });
    const withFilter = reducer(
      {},
      actions.setFilter(
        'users',
        filter({ uuid: 'o1', meta: { tags: ['a', 'b'], since: 3 } }),
      ),
    );

    it('keeps the state when the value is equal, in a different key order', () => {
      const state = reducer(
        withFilter,
        actions.setFilter(
          'users',
          filter({ meta: { since: 3, tags: ['a', 'b'] }, uuid: 'o1' }),
        ),
      );
      // tablesReducer always copies the outer object; the table's own state
      // is what stays the same.
      expect(state.users).toBe(withFilter.users);
    });

    it('replaces the filter when a nested value changes', () => {
      const state = reducer(
        withFilter,
        actions.setFilter(
          'users',
          filter({ uuid: 'o1', meta: { tags: ['b', 'a'], since: 3 } }),
        ),
      );
      expect(state.users).not.toBe(withFilter.users);
      expect(state.users.filtersStorage).toEqual([
        filter({ uuid: 'o1', meta: { tags: ['b', 'a'], since: 3 } }),
      ]);
    });
  });
});
