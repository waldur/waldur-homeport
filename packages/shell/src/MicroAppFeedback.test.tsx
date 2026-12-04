import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  feedbackCollectorsAvailableRetrieve,
  feedbackReportsCreate,
  usersMeRetrieve,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import {
  AppFeedbackButton,
  captureAppContext,
  SendAppFeedbackDialog,
} from './MicroAppFeedback';
import { CurrentUserProvider } from './useCurrentUser';

const COLLECTOR = { uuid: 'c1', name: 'Pilot feedback' };

const renderButton = (feedbackApps: string[]) => {
  vi.mocked(usersMeRetrieve).mockResolvedValue({
    data: { uuid: 'u1', permissions: [], micro_app_feedback: feedbackApps },
  } as any);
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CurrentUserProvider>
        <AppFeedbackButton appName="ai-inference" />
      </CurrentUserProvider>
    </QueryClientProvider>,
  );
};

describe('AppFeedbackButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(feedbackCollectorsAvailableRetrieve).mockResolvedValue({
      data: COLLECTOR,
    } as any);
    vi.mocked(feedbackReportsCreate).mockResolvedValue({ data: {} } as any);
  });

  it("opens the dialog with the app's collector", async () => {
    const user = userEvent.setup();
    renderButton(['ai-inference']);
    await user.click(
      await screen.findByRole('button', { name: 'Send feedback' }),
    );
    expect(useModal().openDialog).toHaveBeenCalledWith(SendAppFeedbackDialog, {
      resolve: { collector: COLLECTOR, appName: 'ai-inference' },
      size: 'md',
    });
  });

  it('is absent while the app does not collect feedback', async () => {
    renderButton(['my-infrastructure']);
    await waitFor(() => expect(usersMeRetrieve).toHaveBeenCalled());
    expect(
      screen.queryByRole('button', { name: 'Send feedback' }),
    ).not.toBeInTheDocument();
    expect(feedbackCollectorsAvailableRetrieve).not.toHaveBeenCalled();
  });
});

describe('SendAppFeedbackDialog', () => {
  it('sends a report that names the app', async () => {
    vi.mocked(feedbackReportsCreate).mockResolvedValue({ data: {} } as any);
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SendAppFeedbackDialog
          resolve={{ collector: COLLECTOR as any, appName: 'ai-inference' }}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /Something is wrong/ }));
    await user.type(screen.getByLabelText('Comment'), 'The key list is empty.');
    // The button is drawn again once it is enabled: ask for it anew.
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() =>
      expect(feedbackReportsCreate).toHaveBeenCalledWith({
        body: expect.objectContaining({
          collector: 'c1',
          sentiment: 'negative',
          comment: 'The key list is empty.',
          context: expect.objectContaining({ micro_app: 'ai-inference' }),
        }),
      }),
    );
  });
});

describe('captureAppContext', () => {
  it('leaves the query string out of the address', () => {
    const location = window.location;
    Object.defineProperty(window, 'location', {
      value: { pathname: '/ai-inference/keys/', search: '?token=secret' },
      configurable: true,
    });
    try {
      expect(captureAppContext('ai-inference')).toMatchObject({
        micro_app: 'ai-inference',
        path: '/ai-inference/keys/',
      });
    } finally {
      Object.defineProperty(window, 'location', {
        value: location,
        configurable: true,
      });
    }
  });
});
