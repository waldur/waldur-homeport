import { waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { combineReducers, legacy_createStore as createStore } from 'redux';
import { describe, expect, it, vi } from 'vitest';
import {
  proposalReviewsFacetsList,
  proposalReviewsList,
} from 'waldur-js-client';

import { DrawerProvider } from '@/drawer/DrawerContext';
import { tablesReducer } from '@/table/store';
import { renderWithProviders } from '@/test/harness';

import { MyReviewsPage } from './MyReviewsPage';

vi.mock('./MyReviewsLayout', () => ({
  MyReviewsLayout: ({ children }) => children,
}));
vi.mock('./tabs', () => ({ useMyReviewsTabs: () => [] }));

describe('MyReviewsPage', () => {
  it('asks for what an expanded row loads its proposal and labels by', async () => {
    vi.mocked(proposalReviewsFacetsList).mockReturnValue(
      new Promise(() => undefined) as any,
    );
    vi.mocked(proposalReviewsList).mockResolvedValue({
      data: [],
      response: new Response('[]', { headers: { 'x-result-count': '0' } }),
    } as any);
    const store = createStore(
      combineReducers({
        tables: tablesReducer,
        workspace: (state = { user: { uuid: 'u1' } }) => state,
      }),
    );
    renderWithProviders(
      <Provider store={store}>
        <DrawerProvider>
          <MyReviewsPage />
        </DrawerProvider>
      </Provider>,
    );

    await waitFor(() =>
      expect(
        vi
          .mocked(proposalReviewsList)
          .mock.calls.some(([options]) =>
            ['proposal', 'proposal_uuid', 'call_uuid'].every((field) =>
              (options.query.field as string[])?.includes(field),
            ),
          ),
      ).toBe(true),
    );
  });
});
