import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedbackReportsCreate } from 'waldur-js-client';

import { SendFeedbackDialog } from './SendFeedbackDialog';
import { FeedbackCollector, FeedbackDraft, WidgetDialogResolve } from './types';

const collector = {
  uuid: 'c1',
  name: 'Pilot feedback',
  intro: '',
  allow_screenshots: true,
  show_launcher: false,
} as FeedbackCollector;

const renderDialog = (resolve: Partial<WidgetDialogResolve>) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SendFeedbackDialog
        resolve={{
          collector,
          draft: {
            step: 'review',
            sentiment: 'negative',
            comment: 'The key list is empty.',
            context: { micro_app: 'ai-inference', path: '/ai-inference/' },
            removed: [],
          },
          pickElement: vi.fn(),
          captureScreenshot: vi.fn(),
          uploadScreenshot: vi.fn(),
          editScreenshot: vi.fn(),
          ...resolve,
        }}
      />
    </QueryClientProvider>,
  );

describe('SendFeedbackDialog', () => {
  beforeEach(() => {
    vi.mocked(feedbackReportsCreate).mockReset();
    vi.mocked(feedbackReportsCreate).mockResolvedValue({ data: {} } as any);
  });

  it("sends an app's report with its screenshot as a file", async () => {
    const blob = new Blob(['png'], { type: 'image/png' });
    const onSent = vi.fn();
    renderDialog({
      draft: {
        step: 'review',
        sentiment: 'negative',
        comment: 'The key list is empty.',
        screenshot: { blob, url: 'blob:shot' },
        context: { micro_app: 'ai-inference', path: '/ai-inference/' },
        removed: [],
      },
      onSent,
    });
    expect(screen.getByAltText('Screenshot to send')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const [options] = vi.mocked(feedbackReportsCreate).mock.calls[0];
    expect(options.body).toMatchObject({
      collector: 'c1',
      sentiment: 'negative',
      comment: 'The key list is empty.',
      screenshot: blob,
      context: { micro_app: 'ai-inference', path: '/ai-inference/' },
    });
    expect(options).toHaveProperty('bodySerializer');
  });

  it('leaves out the context fields the user removed', async () => {
    renderDialog({
      draft: {
        step: 'review',
        sentiment: 'idea',
        comment: 'Group keys by project.',
        context: { micro_app: 'ai-inference', path: '/ai-inference/' },
        removed: ['path'],
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(feedbackReportsCreate).toHaveBeenCalled());
    const [options] = vi.mocked(feedbackReportsCreate).mock.calls[0];
    expect(options.body.context).toEqual({ micro_app: 'ai-inference' });
    expect(options.body.screenshot).toBeUndefined();
  });

  it('offers the screenshot options on the Show step', async () => {
    const captureScreenshot = vi.fn();
    renderDialog({
      draft: { step: 'show', context: {}, removed: [] },
      captureScreenshot,
    });
    expect(screen.getByText('Point at an element')).toBeInTheDocument();
    expect(screen.getByText('Capture the page')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Capture' }));
    expect(captureScreenshot).toHaveBeenCalledWith(
      expect.objectContaining({ step: 'show' }),
    );
  });

  const element = { label: 'Keys' } as FeedbackDraft['element'];
  const screenshot = { blob: new Blob(['png']), url: 'blob:shot' };

  it.each([
    ['a captured page', { screenshot }, false],
    ['a pointed element', { element }, false],
    ['an element whose capture failed', { element, captureFailed: true }, true],
  ])('offers only what is still missing with %s', (_, shown, canCapture) => {
    renderDialog({
      draft: { step: 'show', context: {}, removed: [], ...shown },
    });
    expect(screen.queryByText('Point at an element')).not.toBeInTheDocument();
    expect(screen.queryAllByText('Capture the page')).toHaveLength(
      canCapture ? 1 : 0,
    );
  });

  it('removes a pointed element together with its screenshot', async () => {
    URL.revokeObjectURL = vi.fn();
    renderDialog({
      draft: { step: 'show', element, screenshot, context: {}, removed: [] },
    });
    expect(screen.getByText('Element: Keys')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByText('Element: Keys')).not.toBeInTheDocument();
    expect(screen.queryByAltText('Screenshot to send')).not.toBeInTheDocument();
    expect(screen.getByText('Point at an element')).toBeInTheDocument();
  });
});

describe('SendFeedbackDialog comment step', () => {
  it.each([
    ['positive', 'What works well, and how does it help you?'],
    ['negative', 'What did you expect, and what happened instead?'],
    ['idea', 'What would you like to do, and how would it help you?'],
  ] as const)('asks a %s report the matching question', (sentiment, prompt) => {
    renderDialog({
      draft: { step: 'comment', sentiment, context: {}, removed: [] },
    });
    expect(screen.getByText(prompt)).toBeInTheDocument();
  });

  it('keeps Next disabled until a positive report has a comment', () => {
    renderDialog({
      draft: {
        step: 'comment',
        sentiment: 'positive',
        context: {},
        removed: [],
      },
    });
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });
});
