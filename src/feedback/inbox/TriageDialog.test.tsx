import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { feedbackReportsPartialUpdate } from 'waldur-js-client';

import { FeedbackReport } from '../types';

import { TriageDialog } from './TriageDialog';

const report = (uuid: string) =>
  ({ uuid, state: 'new', tags: [], comment: '' }) as FeedbackReport;

describe('TriageDialog', () => {
  it('closes every selected report with the same reply', async () => {
    vi.mocked(feedbackReportsPartialUpdate).mockResolvedValue({} as any);
    const refetch = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TriageDialog
          resolve={{ rows: [report('a'), report('b')], refetch, mode: 'close' }}
        />
      </QueryClientProvider>,
    );
    screen.getByText('Applies to 2 selected reports.');
    await userEvent.click(screen.getByRole('radio', { name: 'Done' }));
    await userEvent.type(screen.getByRole('textbox'), 'Fixed');
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(
      vi.mocked(feedbackReportsPartialUpdate).mock.calls.map(([args]) => args),
    ).toEqual(
      ['a', 'b'].map((uuid) => ({
        path: { uuid },
        body: { state: 'done', resolution_message: 'Fixed' },
      })),
    );
  });

  it('marks the screenshot of one report as OK to share', async () => {
    vi.mocked(feedbackReportsPartialUpdate).mockReset();
    vi.mocked(feedbackReportsPartialUpdate).mockResolvedValue({} as any);
    const refetch = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TriageDialog
          resolve={{
            resource: { ...report('a'), screenshot: 'a.webp' },
            refetch,
            mode: 'tags',
          }}
        />
      </QueryClientProvider>,
    );
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Screenshot OK to share' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(vi.mocked(feedbackReportsPartialUpdate).mock.calls[0][0]).toEqual({
      path: { uuid: 'a' },
      body: { tags: [], internal_note: '', screenshot_shareable: true },
    });
  });

  it('leaves the screenshot flag alone when only the tags change', async () => {
    vi.mocked(feedbackReportsPartialUpdate).mockReset();
    vi.mocked(feedbackReportsPartialUpdate).mockResolvedValue({} as any);
    const refetch = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TriageDialog
          resolve={{
            resource: { ...report('a'), screenshot: 'a.webp' },
            refetch,
            mode: 'tags',
          }}
        />
      </QueryClientProvider>,
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Internal note' }),
      'Seen',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(
      vi.mocked(feedbackReportsPartialUpdate).mock.calls[0][0].body,
    ).toEqual({ tags: [], internal_note: 'Seen' });
  });
});
