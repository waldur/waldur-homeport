import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { describe, expect, it, vi } from 'vitest';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { FeedbackReport } from '../types';

import {
  FeedbackBulkActions,
  LoadedRowsContext,
} from './FeedbackReportActions';

const report = (uuid: string, extra: Partial<FeedbackReport> = {}) =>
  ({ uuid, state: 'new', tags: [], comment: '', ...extra }) as FeedbackReport;

describe('FeedbackBulkActions', () => {
  it('exports the picked reports as the table has them now', async () => {
    // Picked before the flag was set in the expanded row.
    const picked = [report('a', { screenshot: 'a.webp' }), report('b')];
    const loaded = [
      report('a', { screenshot: 'a.webp', screenshot_shareable: true }),
    ];
    renderWithProviders(
      <Provider
        store={configureStore()({ workspace: { user: { is_staff: true } } })}
      >
        <LoadedRowsContext.Provider value={loaded}>
          <FeedbackBulkActions rows={picked} refetch={vi.fn()} />
        </LoadedRowsContext.Provider>
      </Provider>,
    );
    await userEvent.click(screen.getByRole('button'));
    await userEvent.click(await screen.findByText('Export selected…'));
    const [, options] = vi.mocked(useModal().openDialog).mock.calls.at(-1);
    expect(options.resolve.selection.rows).toEqual([loaded[0], picked[1]]);
  });
});
