import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { MailCustomisePane } from './MailCustomisePane';

// The SDK is mocked for every test (test/setupTests.js).

const wording = (extra = {}) => ({
  uuid: 'call-wording',
  key: 'workflow_step_event:call_team',
  mail_type: 'workflow_step_event',
  variant: 'call_team',
  step: null,
  step_name: null,
  subject: 'Call wording {{ step_name }}',
  body_text: 'Call body',
  body_html: '',
  enabled: true,
  updated_by_name: 'Manager',
  ...extra,
});

const mailType = (stepOverrides: any[] = []) => ({
  key: 'workflow_step_event:call_team',
  mail_type: 'workflow_step_event',
  variant: 'call_team',
  label: 'Workflow step event, to the call team and evaluators',
  audience: 'call_team',
  variables: [{ name: 'step_name', description: 'The step.' }],
  portal_wording: { subject: 'Portal', body_text: 'Portal', body_html: '' },
  portal_overridden: false,
  override: wording(),
  step_overrides: stepOverrides,
});

const target = {
  step: 'response',
  stepName: 'Response to reviews',
  trigger: 'step_started',
  recipient: 'call_managers',
};

/** The pane on its page: Save and its companions go to the footer. */
const Page = () => {
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <MailCustomisePane
        callUuid="call-uuid"
        mailKey="workflow_step_event:call_team"
        target={target}
        footerSlot={footer}
      />
      <div data-testid="footer" ref={setFooter} />
    </>
  );
};

const renderPage = () =>
  renderWithProviders(
    <Provider
      store={configureStore()({
        tables: {},
        workspace: { user: { is_staff: false } },
      })}
    >
      <Page />
    </Provider>,
  );

const footer = () => within(screen.getByTestId('footer'));

describe('MailCustomisePane on a step', () => {
  beforeEach(() => {
    vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewDraft,
    ).mockResolvedValue({
      data: { subject: 's', text: 't', html: '<p>t</p>' },
    } as any);
    vi.mocked(
      sdk.proposalProtectedCallsNotificationOverridesSet,
    ).mockResolvedValue({ data: wording() } as any);
    vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewSend,
    ).mockResolvedValue({
      data: { sent: true, email: 'me@example.com', detail: '' },
    } as any);
  });

  it('words every step by default, and the step alone when chosen', async () => {
    vi.mocked(
      sdk.proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({ data: [mailType()] } as any);
    renderPage();

    expect(
      await screen.findByText('Shared by every step of this call'),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('radio', { name: 'Response to reviews only' }),
    );
    expect(
      await screen.findByText('Only for Response to reviews'),
    ).toBeInTheDocument();
    await userEvent.click(footer().getByTestId('mail-wording-save'));

    await waitFor(() =>
      expect(
        sdk.proposalProtectedCallsNotificationOverridesSet,
      ).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(
      sdk.proposalProtectedCallsNotificationOverridesSet,
    ).mock.calls[0][0];
    expect(body.step).toBe('response');
    // A step's own wording starts from the call's.
    expect(body.subject).toBe('Call wording {{ step_name }}');
  });

  it("opens on the step's own wording when it has one", async () => {
    vi.mocked(
      sdk.proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({
      data: [
        mailType([
          wording({
            uuid: 'step-wording',
            step: 'response',
            step_name: 'Response to reviews',
            subject: 'You have 10 days to rebut',
          }),
        ]),
      ],
    } as any);
    renderPage();

    expect(
      await screen.findByText('Only for Response to reviews'),
    ).toBeInTheDocument();
    expect(
      footer().getByRole('button', { name: 'Save for this step' }),
    ).toBeInTheDocument();
    expect(
      footer().getByRole('button', { name: 'Reset to default' }),
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue('You have 10 days to rebut'),
    ).toBeInTheDocument();
  });

  it('sends the wording being edited to the user alone', async () => {
    vi.mocked(
      sdk.proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({ data: [mailType()] } as any);
    renderPage();

    await userEvent.click(
      await footer().findByTestId('mail-wording-send-to-me'),
    );
    await waitFor(() =>
      expect(
        sdk.proposalProtectedCallsNotificationPreviewSend,
      ).toHaveBeenCalled(),
    );
    const { path, body } = vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewSend,
    ).mock.calls[0][0];
    expect(path).toEqual({ uuid: 'call-uuid' });
    expect(body).toMatchObject({
      step: 'response',
      trigger: 'step_started',
      recipient: 'call_managers',
      subject: 'Call wording {{ step_name }}',
      body_text: 'Call body',
      for_step: false,
    });
  });
});
