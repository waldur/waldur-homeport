import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  feedbackReportsBulkDelete,
  feedbackReportsCount,
  feedbackReportsDestroy,
} from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';

import { FeedbackReport } from '../types';

import { useDeleteReports } from './DeleteReports';

const report = (uuid: string, extra: Partial<FeedbackReport> = {}) =>
  ({ uuid, state: 'new', tags: [], comment: '', ...extra }) as FeedbackReport;

const DeleteButton = ({ rows, refetch }) => {
  const { mutate } = useDeleteReports(rows, refetch);
  return <button onClick={() => mutate()}>Delete</button>;
};

const clickDelete = async (rows: FeedbackReport[], refetch = vi.fn()) => {
  renderWithProviders(<DeleteButton rows={rows} refetch={refetch} />);
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  return refetch;
};

const countResponse = (count: number) =>
  ({
    response: { headers: new Headers({ 'x-result-count': String(count) }) },
  }) as any;

describe('useDeleteReports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useModal().confirm).mockResolvedValue(undefined);
    vi.mocked(feedbackReportsDestroy).mockResolvedValue({} as any);
    vi.mocked(feedbackReportsBulkDelete).mockResolvedValue({} as any);
    vi.mocked(feedbackReportsCount).mockResolvedValue(countResponse(0));
  });

  it('deletes one report with its own endpoint', async () => {
    const refetch = await clickDelete([report('a')]);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(feedbackReportsDestroy).toHaveBeenCalledWith({
      path: { uuid: 'a' },
    });
    expect(feedbackReportsBulkDelete).not.toHaveBeenCalled();
  });

  it('deletes several reports in one request', async () => {
    const refetch = await clickDelete([report('a'), report('b')]);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(feedbackReportsBulkDelete).toHaveBeenCalledWith({
      body: { uuids: ['a', 'b'] },
    });
    expect(feedbackReportsDestroy).not.toHaveBeenCalled();
  });

  it('deletes nothing when the confirmation is cancelled', async () => {
    vi.mocked(useModal().confirm).mockRejectedValue(undefined);
    await clickDelete([report('a')]);
    await waitFor(() => expect(useModal().confirm).toHaveBeenCalled());
    // Let the rejected confirmation settle before checking.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(feedbackReportsDestroy).not.toHaveBeenCalled();
  });

  it('counts the duplicates that stay and the escalated reports', async () => {
    vi.mocked(useModal().confirm).mockReturnValue(new Promise(() => {}));
    // Three duplicates point at the selection; one of them, "b", goes too.
    vi.mocked(feedbackReportsCount).mockResolvedValue(countResponse(3));
    await clickDelete([
      report('a', { issue_uuid: 'i1' }),
      report('b', { duplicate_of: 'a' }),
    ]);

    const [title, body, options] = vi.mocked(useModal().confirm).mock.calls[0];
    expect(title).toBe('Delete 2 feedback reports');
    expect(options).toEqual({ forDeletion: true });
    renderWithProviders(<div>{body}</div>);
    expect(
      await screen.findByText(
        'Reports marked as duplicates of these stay, without the link: 2.',
      ),
    ).toBeInTheDocument();
    screen.getByText(
      'Support requests created from these keep their copy of the comment and screenshot: 1.',
    );
    // One comma-separated value: the backend reads only the last repeated one.
    expect(feedbackReportsCount).toHaveBeenCalledWith({
      query: { duplicate_of_uuid: ['a,b'] },
    });
  });

  it('asks in chunks, so a long selection keeps each URL short', async () => {
    vi.mocked(useModal().confirm).mockReturnValue(new Promise(() => {}));
    const rows = Array.from({ length: 150 }, (_, i) => report(`r${i}`));
    await clickDelete(rows);
    const [, body] = vi.mocked(useModal().confirm).mock.calls[0];
    renderWithProviders(<div>{body}</div>);
    await waitFor(() => expect(feedbackReportsCount).toHaveBeenCalledTimes(2));
    expect(
      vi
        .mocked(feedbackReportsCount)
        .mock.calls.map(
          ([args]) => args.query.duplicate_of_uuid[0].split(',').length,
        ),
    ).toEqual([100, 50]);
  });

  it('still warns about duplicates when they cannot be counted', async () => {
    vi.mocked(useModal().confirm).mockReturnValue(new Promise(() => {}));
    vi.mocked(feedbackReportsCount).mockRejectedValue(new Error('down'));
    await clickDelete([report('a')]);
    const [, body] = vi.mocked(useModal().confirm).mock.calls[0];
    renderWithProviders(<div>{body}</div>);
    screen.getByText('Checking for duplicates…');
    expect(
      await screen.findByText(
        'Reports marked as duplicates of these stay, without the link.',
      ),
    ).toBeInTheDocument();
  });
});
