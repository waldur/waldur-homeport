import { renderWithProviders } from '@/test/harness';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { useModal } from 'waldur-ui';

import { MailCustomisePane } from './MailCustomisePane';
import { MailTarget, mailTypesKey } from './queries';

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

interface PageProps {
  mail?: MailTarget;
  mailKey?: string;
  onDirtyChange?(dirty: boolean): void;
}

/** The pane on its page: Save and its companions go to the footer. */
const Page = ({
  mail = target,
  mailKey = 'workflow_step_event:call_team',
  onDirtyChange,
}: PageProps) => {
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<HTMLParagraphElement | null>(null);
  return (
    <>
      <p data-testid="status" ref={setStatus} />
      <MailCustomisePane
        callUuid="call-uuid"
        mailKey={mailKey}
        target={mail}
        footerSlot={footer}
        statusSlot={status}
        onDirtyChange={onDirtyChange}
      />
      <div data-testid="footer" ref={setFooter} />
    </>
  );
};

const renderPage = (mail?: MailTarget, props: PageProps = {}) =>
  renderWithProviders(
    <Provider store={createTablesStore()}>
      <Page mail={mail} {...props} />
    </Provider>,
  );

const mockMailTypes = (...data: object[]) =>
  vi
    .mocked(sdk.proposalProtectedCallsNotificationMailTypesList)
    .mockResolvedValue({ data } as any);

const footer = () => within(screen.getByTestId('footer'));

/** The subject's box, once the wording is read. */
const subjectBox = async () =>
  within(await screen.findByRole('tabpanel', { name: 'Subject' })).getByRole(
    'textbox',
  );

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

  it('warns that a mail of no one step is shared by every step', async () => {
    vi.mocked(
      sdk.proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({
      data: [
        mailType([
          wording({ step: 'response', step_name: 'Response to reviews' }),
          wording({ step: 'report', step_name: 'Report', enabled: false }),
        ]),
      ],
    } as any);
    renderPage({ mailType: 'workflow_step_event', variant: 'call_team' });

    const scope = await screen.findByTestId('mail-wording-scope');
    expect(scope).toHaveTextContent('Shared by every step of this call');
    // Not the step whose own wording is switched off.
    expect(scope).toHaveTextContent(
      'Not sent for the steps that word it themselves: Response to reviews.',
    );
    await userEvent.click(footer().getByTestId('mail-wording-send-to-me'));
    await waitFor(() =>
      expect(
        sdk.proposalProtectedCallsNotificationPreviewSend,
      ).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewSend,
    ).mock.lastCall[0];
    expect(body).toMatchObject({
      mail_type: 'workflow_step_event',
      variant: 'call_team',
      for_step: false,
    });
  });

  it('shows the tab with the error when a save is refused', async () => {
    mockMailTypes(mailType());
    vi.mocked(
      sdk.proposalProtectedCallsNotificationOverridesSet,
    ).mockRejectedValue({
      response: { status: 400 },
      data: { body_html: ['Template error: Unexpected end of expression.'] },
    });
    renderPage();
    const subject = await screen.findByDisplayValue(
      'Call wording {{ step_name }}',
    );
    await userEvent.type(subject, '!');
    expect(screen.getByRole('tab', { name: 'Subject' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await userEvent.click(footer().getByTestId('mail-wording-save'));

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'HTML message' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(
      within(screen.getByRole('tabpanel', { name: 'HTML message' })).getByText(
        /Unexpected end of expression/,
      ),
    ).toBeInTheDocument();
    // What was typed is still there to save.
    expect(subject).toHaveValue('Call wording {{ step_name }}!');
  });

  it('keeps the text being written when the wording is read again', async () => {
    mockMailTypes(mailType());
    const { queryClient } = renderPage();
    const subject = await screen.findByDisplayValue(
      'Call wording {{ step_name }}',
    );
    await userEvent.type(subject, '!');

    mockMailTypes({
      ...mailType(),
      override: wording({ subject: 'Theirs', updated_by_name: 'Colleague' }),
    });
    await queryClient.refetchQueries({ queryKey: mailTypesKey('call-uuid') });
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('Colleague'),
    );
    expect(subject).toHaveValue('Call wording {{ step_name }}!');
  });

  it('shows what was changed elsewhere while nothing is written', async () => {
    mockMailTypes(mailType());
    const { queryClient } = renderPage();
    const subject = await screen.findByDisplayValue(
      'Call wording {{ step_name }}',
    );
    mockMailTypes({ ...mailType(), override: wording({ subject: 'Theirs' }) });
    await queryClient.refetchQueries({ queryKey: mailTypesKey('call-uuid') });
    await waitFor(() => expect(subject).toHaveValue('Theirs'));
  });

  it('has nothing left to save once saved, though it cannot be read again', async () => {
    mockMailTypes({ ...mailType(), override: null });
    const onDirtyChange = vi.fn();
    renderPage(
      { mailType: 'workflow_step_event', variant: 'call_team' },
      { onDirtyChange },
    );
    const subject = await subjectBox();
    expect(subject).toHaveValue('Portal');
    await userEvent.type(subject, '!');
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));

    vi.mocked(
      sdk.proposalProtectedCallsNotificationMailTypesList,
    ).mockRejectedValue(new Error('502'));
    vi.mocked(
      sdk.proposalProtectedCallsNotificationOverridesSet,
    ).mockResolvedValue({ data: wording({ subject: 'Portal!' }) } as any);
    await userEvent.click(footer().getByTestId('mail-wording-save'));

    expect(
      await footer().findByRole('button', { name: 'Reset to default' }),
    ).toBeInTheDocument();
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    expect(subject).toHaveValue('Portal!');
  });

  it('drops the text discarded on switching whom it is worded for', async () => {
    mockMailTypes(mailType());
    renderPage();
    const subject = await screen.findByDisplayValue(
      'Call wording {{ step_name }}',
    );
    await userEvent.type(subject, '!');
    vi.mocked(useModal().confirm).mockResolvedValueOnce(undefined);
    await userEvent.click(
      screen.getByRole('radio', { name: 'Response to reviews only' }),
    );
    expect(
      await screen.findByText('Only for Response to reviews'),
    ).toBeInTheDocument();
    expect(subject).toHaveValue('Call wording {{ step_name }}');
  });

  it("says that a wording switched off is not sent, and starts no step's from it", async () => {
    mockMailTypes({ ...mailType(), override: wording({ enabled: false }) });
    renderPage();
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent(
        "This call's own wording is switched off: the portal's is sent.",
      ),
    );
    await userEvent.click(
      screen.getByRole('radio', { name: 'Response to reviews only' }),
    );
    await waitFor(async () => expect(await subjectBox()).toHaveValue('Portal'));
    expect(screen.getByTestId('status')).toHaveTextContent(
      "Starts from the portal's wording.",
    );
  });

  describe('of a mail sent on several events', () => {
    const report = {
      ...mailType(),
      key: 'round_report_requested',
      mail_type: 'round_report_requested',
      variant: '',
      override: null,
    };
    const sent = (event: string, ...mail_types: string[]) => ({
      event,
      mail_types,
      audience: [],
    });

    beforeEach(() => {
      mockMailTypes(report);
      vi.mocked(
        sdk.proposalProtectedCallsWorkflowDescriptionRetrieve,
      ).mockResolvedValue({
        data: {
          steps: [],
          notifications: {
            always_sent: [
              sent('round_report_requested', 'round_report_requested'),
              sent('round_report_due', 'round_report_requested'),
              sent('proposal_submitted', 'new_proposal_submitted'),
            ],
          },
        },
      } as any);
    });

    it.each([
      ['round_report_due', 'Round report requested.'],
      [undefined, 'Round report requested, Round report due.'],
    ])('names the others opened as %s', async (event, others) => {
      renderPage(
        { event, mailType: 'round_report_requested' },
        { mailKey: 'round_report_requested' },
      );
      expect(await screen.findByTestId('mail-wording-alike')).toHaveTextContent(
        `Saving it also changes: ${others}`,
      );
    });
  });
});
