import { screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { DrawerProvider } from '@/drawer/DrawerContext';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { StepNotificationsDialog } from './StepNotificationsDialog';

vi.mock('waldur-proposals/src/notifications/MailCustomisePane', () => ({
  MailCustomisePane: ({ mailKey, defaultScope }) => (
    <div data-testid="editor">{`${mailKey} for the ${defaultScope}`}</div>
  ),
}));

const renderDialog = (user: any, state = 'active') => {
  vi.mocked(useUser).mockReturnValue(user);
  vi.mocked(sdk.proposalProtectedCallsRetrieve).mockResolvedValue({
    data: { uuid: 'call-uuid', state },
  } as any);
  return renderWithProviders(
    <DrawerProvider>
      <Provider store={configureStore()({ tables: {}, workspace: { user } })}>
        <StepNotificationsDialog
          resolve={{
            callUuid: 'call-uuid',
            stepKey: 'report',
            mail: { trigger: 'step_started', recipient: 'applicant' },
            page: 'wording',
          }}
        />
      </Provider>
    </DrawerProvider>,
  );
};

describe("The portal's StepNotificationsDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(sdk.callWorkflowStepNotificationRulesList).mockResolvedValue({
      data: [
        {
          uuid: 'rule-uuid',
          trigger: 'step_started',
          recipient: 'applicant',
          days_before: null,
        },
      ],
    } as any);
    vi.mocked(sdk.proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: [{ uuid: 'step-uuid', key: 'report', name: 'Report' }],
    } as any);
    vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewRetrieve,
    ).mockResolvedValue({
      data: {
        key: 'workflow_step_event:applicant',
        subject: 'Report started',
        html: '<p>Hello</p>',
      },
    } as any);
  });

  it("words a step's mail in the portal's editor, for the step first", async () => {
    renderDialog({ is_staff: true });
    expect(await screen.findByTestId('editor')).toHaveTextContent(
      'workflow_step_event:applicant for the step',
    );
  });

  it.each([
    ['to whoever may not change the call', { permissions: [] }, 'active'],
    ['on an archived call', { is_staff: true }, 'archived'],
  ])('shows the preview only %s', async (_, user, state) => {
    renderDialog(user, state);
    expect(
      await screen.findByTestId('step-notification-preview'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('step-notification-pages')).toBeNull();
    expect(screen.queryByTestId('editor')).toBeNull();
  });
});
