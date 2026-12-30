import {
  focusManager,
  onlineManager,
  QueryClient,
} from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  feedbackReportsCount,
  feedbackReportsExport,
  feedbackReportsList,
} from 'waldur-js-client';

import { OWN_ERROR_STATE } from '@/core/queryRetry';
import { saveFile } from '@/table/exporters/saveFile';
import { renderWithProviders } from '@/test/harness';

import { FeedbackReport } from '../types';

import { MAX_EXPORT } from './exportReports';
import { ExportReportsDialog } from './ExportReportsDialog';

vi.mock('@/table/exporters/saveFile', () => ({ saveFile: vi.fn() }));

const report = (uuid: string, extra: Partial<FeedbackReport> = {}) =>
  ({ uuid, state: 'new', tags: [], comment: '', ...extra }) as FeedbackReport;

const countResponse = (count: number) =>
  ({
    response: { headers: new Headers({ 'x-result-count': String(count) }) },
  }) as any;

const exportButton = () => screen.getByRole('button', { name: 'Export' });

describe('ExportReportsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('counts the picked shareable screenshots from the rows', async () => {
    renderWithProviders(
      <ExportReportsDialog
        resolve={{
          selection: {
            rows: [
              report('a', { screenshot: 'a.webp', screenshot_shareable: true }),
              report('b', { screenshot: 'b.webp' }),
              report('c', { screenshot_shareable: true }),
            ],
          },
        }}
      />,
    );
    screen.getByText('3 reports, with 1 screenshot marked as OK to share.');
    expect(exportButton()).toBeEnabled();
    await userEvent.click(screen.getByRole('radio', { name: 'None' }));
    screen.getByText('3 reports, without screenshots.');
    expect(feedbackReportsList).not.toHaveBeenCalled();
    expect(feedbackReportsCount).not.toHaveBeenCalled();
  });

  it('counts the matching reports and their shareable screenshots', async () => {
    vi.mocked(feedbackReportsCount)
      .mockResolvedValueOnce(countResponse(40))
      .mockResolvedValueOnce(countResponse(3));
    renderWithProviders(
      <ExportReportsDialog
        resolve={{ selection: { filter: { sentiment: ['negative'] } } }}
      />,
    );
    await screen.findByText(
      '40 reports, with 3 screenshots marked as OK to share.',
    );
    expect(feedbackReportsCount).toHaveBeenLastCalledWith({
      query: {
        sentiment: ['negative'],
        has_screenshot: true,
        screenshot_shareable: true,
      },
    });
  });

  it('asks to narrow a selection over the cap', async () => {
    vi.mocked(feedbackReportsCount).mockResolvedValue(
      countResponse(MAX_EXPORT + 1),
    );
    renderWithProviders(
      <ExportReportsDialog resolve={{ selection: { filter: {} } }} />,
    );
    await screen.findByText(/A package holds at most 500/);
    expect(exportButton()).toBeDisabled();
  });

  it('leaves the check to the server when counting fails', async () => {
    vi.mocked(feedbackReportsCount).mockRejectedValue(new Error('500'));
    renderWithProviders(
      <ExportReportsDialog resolve={{ selection: { filter: {} } }} />,
    );
    await screen.findByText(/Unable to count reports/);
    expect(exportButton()).toBeEnabled();
  });

  it('keeps a failed count in the dialog', async () => {
    vi.mocked(feedbackReportsCount).mockRejectedValue(
      Object.assign(new Error('404'), { response: { status: 404 } }),
    );
    const { queryClient } = renderWithProviders(
      <ExportReportsDialog resolve={{ selection: { filter: {} } }} />,
    );
    await screen.findByText(/Unable to count reports/);
    expect(
      queryClient
        .getQueryCache()
        .find({ queryKey: ['FeedbackReportsExportCounts', {}] })?.meta,
    ).toEqual(OWN_ERROR_STATE);
  });

  it('does not count again when the window regains focus', async () => {
    vi.mocked(feedbackReportsCount).mockResolvedValue(countResponse(4));
    // The app refetches on focus by default; the test client does not.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true } },
    });
    renderWithProviders(
      <ExportReportsDialog resolve={{ selection: { filter: {} } }} />,
      { queryClient },
    );
    await screen.findByText(/4 reports/);
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByTestId('export-summary').textContent).toMatch(
      /4 reports/,
    );
    expect(exportButton()).toBeEnabled();
    expect(feedbackReportsCount).toHaveBeenCalledTimes(2);
    focusManager.setFocused(undefined);
  });

  it('waits for the count while the browser is offline', () => {
    onlineManager.setOnline(false);
    try {
      renderWithProviders(
        <ExportReportsDialog resolve={{ selection: { filter: {} } }} />,
      );
      expect(screen.getByTestId('export-summary').textContent).toBe(
        'Counting reports…',
      );
      expect(exportButton()).toBeDisabled();
      expect(feedbackReportsCount).not.toHaveBeenCalled();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('downloads the zip the server builds', async () => {
    const zip = new Blob(['zip']);
    vi.mocked(feedbackReportsExport).mockResolvedValue({ data: zip } as any);
    renderWithProviders(
      <ExportReportsDialog resolve={{ selection: { rows: [report('a')] } }} />,
    );
    await screen.findByText(
      '1 report, with 0 screenshots marked as OK to share.',
    );
    await userEvent.click(screen.getByRole('radio', { name: 'As written' }));
    await userEvent.click(exportButton());
    await waitFor(() => expect(saveFile).toHaveBeenCalled());
    expect(feedbackReportsExport).toHaveBeenCalledWith(
      expect.objectContaining({
        parseAs: 'blob',
        body: expect.objectContaining({ uuids: ['a'], comment: 'as_written' }),
      }),
    );
    expect(vi.mocked(saveFile).mock.calls[0][0]).toBe(zip);
  });
});
