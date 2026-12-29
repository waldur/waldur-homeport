import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { DirtyFormContext } from '@/core/DirtyFormContext';
import { DrawerProvider } from '@/drawer/DrawerContext';
import { useModal } from '@/modal/actions';
import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { StepNotificationsDialog } from './StepNotificationsDialog';

// The SDK is mocked for every test (test/setupTests.js).

vi.mock('waldur-table/src/ActionsDropdown', () => ({
  ActionsDropdown: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/resource/actions/ActionItem', () => ({
  ActionItem: ({ title, action }) => (
    <button type="button" onClick={action}>
      {title}
    </button>
  ),
}));

const step = {
  uuid: 'step-uuid',
  key: 'response_to_reviews',
  name: 'Response to reviews',
  completer: 'applicant',
} as any;

const startRule = {
  uuid: 'start-rule',
  workflow_step: 'step-uuid',
  step: 'response_to_reviews',
  trigger: 'step_started',
  recipient: 'applicant',
  days_before: null,
  is_enabled: true,
  notified_proposal_roles: [],
  proposal_role: null,
  proposal_role_name: null,
} as any;

const deadlineRule = {
  ...startRule,
  uuid: 'deadline-rule',
  trigger: 'deadline_approaching',
  days_before: 3,
  is_enabled: false,
};

const description = {
  steps: [
    {
      key: 'response_to_reviews',
      notifications: [
        {
          trigger: 'step_started',
          recipient: 'applicant',
          days_before: null,
          enabled: true,
          customised: true,
          step_customised: true,
        },
        {
          trigger: 'deadline_approaching',
          recipient: 'applicant',
          days_before: 3,
          enabled: false,
          customised: false,
          step_customised: false,
        },
      ],
    },
  ],
} as any;

const setIsDirty = vi.fn();

const renderDialog = (resolve = {}, user: any = { is_staff: true }) => {
  vi.mocked(useUser).mockReturnValue(user);
  return renderWithProviders(
    <DrawerProvider>
      <Provider store={configureStore()({ tables: {}, workspace: { user } })}>
        <DirtyFormContext.Provider value={{ setIsDirty }}>
          <StepNotificationsDialog
            resolve={{
              callUuid: 'call-uuid',
              stepKey: 'response_to_reviews',
              stepName: 'Response to reviews',
              ...resolve,
            }}
          />
        </DirtyFormContext.Provider>
      </Provider>
    </DrawerProvider>,
  );
};

describe('StepNotificationsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(sdk.callWorkflowStepNotificationRulesList).mockResolvedValue({
      data: [startRule, deadlineRule],
    } as any);
    vi.mocked(sdk.proposalProtectedCallsRetrieve).mockResolvedValue({
      data: { uuid: 'call-uuid', state: 'active' },
    } as any);
    vi.mocked(sdk.proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: [step],
    } as any);
    vi.mocked(
      sdk.proposalProtectedCallsWorkflowDescriptionRetrieve,
    ).mockResolvedValue({ data: description } as any);
    vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewRetrieve,
    ).mockResolvedValue({
      data: {
        key: 'workflow_step_event:applicant',
        label: 'Workflow step event, to the applicant',
        subject: 'Response to reviews: you have 10 days',
        text: 'Hello',
        html: '<p>Hello</p>',
        source: 'step',
      },
    } as any);
    vi.mocked(
      sdk.proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({ data: [] } as any);
    vi.mocked(sdk.rolesList).mockResolvedValue({ data: [] } as any);
    vi.mocked(sdk.proposalProtectedCallsProposalRolesList).mockResolvedValue({
      data: [],
    } as any);
  });

  it("shows an applicant rule's proposal roles by their current names", async () => {
    vi.mocked(sdk.callWorkflowStepNotificationRulesList).mockResolvedValue({
      data: [
        { ...startRule, notified_proposal_roles: ['PROPOSAL.MANAGER', 'GONE'] },
        { ...deadlineRule, recipient: 'responsible_role' },
        {
          ...startRule,
          uuid: 'managers-rule',
          recipient: 'call_managers',
          trigger: 'step_completed',
        },
      ],
    } as any);
    vi.mocked(sdk.rolesList).mockResolvedValue({
      data: [{ name: 'PROPOSAL.MANAGER', description: 'Lead applicant' }],
    } as any);
    renderDialog();
    const list = await screen.findByTestId('step-notifications-list');
    expect(
      await within(list).findByText('Applicant (Lead applicant, GONE)'),
    ).toBeVisible();
    // Whoever completes a step the applicant completes is the applicant.
    expect(within(list).getByText(/\(All team roles\)/)).toBeVisible();
    expect(within(list).getByText('Call managers')).toBeVisible();
  });

  it("lists the step's mails, with their state and whose wording", async () => {
    renderDialog();
    const list = await screen.findByTestId('step-notifications-list');
    expect(await within(list).findByText('Step started')).toBeVisible();
    expect(
      within(list).getByText('Deadline approaching (3 days before)'),
    ).toBeVisible();
    expect(within(list).getByText('Customized for this step')).toBeVisible();
    expect(within(list).getByText('Disabled')).toBeVisible();
    expect(within(list).getByText('Default')).toBeVisible();
    expect(await screen.findByTestId('step-notifications-add')).toBeVisible();
    expect(screen.queryByTestId('step-notifications-back')).toBeNull();
  });

  it('names the addresses a rule copies, under its audience', async () => {
    vi.mocked(sdk.callWorkflowStepNotificationRulesList).mockResolvedValue({
      data: [
        {
          ...startRule,
          extra_emails:
            'office@example.org, OFFICE@example.org,, hosting@example.org',
        },
        deadlineRule,
      ],
    } as any);
    renderDialog();
    const list = await screen.findByTestId('step-notifications-list');
    const copies = await within(list).findAllByTestId('rule-extra-emails');
    // Once each, as the backend mails them.
    expect(copies).toHaveLength(1);
    expect(copies[0]).toHaveTextContent(
      'Copied to: office@example.org, hosting@example.org',
    );
  });

  it('opens on the mail it is asked for, on its preview', async () => {
    renderDialog({
      mail: { trigger: 'deadline_approaching', recipient: 'applicant' },
    });
    expect(
      await screen.findByTestId('step-notification-preview'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('This rule is switched off: the mail is not sent.'),
    ).toBeVisible();
    expect(
      sdk.proposalProtectedCallsNotificationPreviewRetrieve,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({
          step: 'response_to_reviews',
          trigger: 'deadline_approaching',
          days_before: 3,
        }),
      }),
    );
    expect(await screen.findByTestId('step-notification-pages')).toBeVisible();
  });

  it("shows the mail's deadline and follows the round picked", async () => {
    const user = userEvent.setup();
    vi.mocked(sdk.proposalProtectedCallsRetrieve).mockResolvedValue({
      data: {
        uuid: 'call-uuid',
        state: 'active',
        rounds: [
          { uuid: 'spring', name: 'Spring round' },
          { uuid: 'autumn', name: 'Autumn round' },
        ],
      },
    } as any);
    vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewRetrieve,
    ).mockResolvedValue({
      data: {
        key: 'workflow_step_event:applicant',
        label: 'Workflow step event, to the applicant',
        subject: 'Reminder',
        text: 'Hello',
        html: '<p>Hello</p>',
        source: 'step',
        deadline: '2027-01-11T22:59:59+00:00',
        deadline_source: 'round_duration',
      },
    } as any);
    renderDialog({
      mail: { trigger: 'deadline_approaching', recipient: 'applicant' },
    });
    // In the reader's own time zone, as the portal shows a time.
    expect(await screen.findByTestId('mail-deadline')).toHaveTextContent(
      /^1[12] Jan 2027, \d\d:59 · the round's duration$/,
    );
    await user.selectOptions(
      await screen.findByRole('combobox', { name: 'Round schedule' }),
      'autumn',
    );
    await waitFor(() =>
      expect(
        sdk.proposalProtectedCallsNotificationPreviewRetrieve,
      ).toHaveBeenLastCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ round: 'autumn' }),
        }),
      ),
    );
  });

  it("goes from a mail's rule back to the step's mails", async () => {
    const user = userEvent.setup();
    renderDialog();
    await screen.findByTestId('step-notifications-list');
    const edits = await screen.findAllByRole('button', {
      name: 'Edit the rule',
    });
    await user.click(edits[0]);
    expect(await screen.findByTestId('mail-rule-form')).toBeInTheDocument();
    // The form's Cancel, not the dialog's Close, in the footer while it shows.
    const footer = within(screen.getByTestId('modal-footer'));
    expect(footer.getByRole('button', { name: 'Cancel' })).toBeVisible();
    expect(footer.queryByRole('button', { name: 'Close' })).toBeNull();
    await user.click(screen.getByTestId('step-notifications-back'));
    expect(
      await screen.findByTestId('step-notifications-list'),
    ).toBeInTheDocument();
  });

  it('asks before leaving a rule with changes not saved', async () => {
    const user = userEvent.setup();
    renderDialog({
      mail: { trigger: 'step_started', recipient: 'applicant' },
      page: 'rule',
    });
    await screen.findByTestId('mail-rule-form');
    await user.click(screen.getByLabelText('Enabled'));
    await user.click(screen.getByTestId('step-notifications-back'));
    await waitFor(() =>
      expect(useModal().confirm).toHaveBeenCalledWith(
        'Discard your changes?',
        expect.any(String),
      ),
    );
  });

  it('makes closing the dialog ask while a page holds changes', async () => {
    const user = userEvent.setup();
    renderDialog({
      mail: { trigger: 'step_started', recipient: 'applicant' },
      page: 'rule',
    });
    await screen.findByTestId('mail-rule-form');
    await user.click(screen.getByLabelText('Enabled'));
    await waitFor(() => expect(setIsDirty).toHaveBeenLastCalledWith(true));
    await user.click(screen.getByLabelText('Enabled'));
    await waitFor(() => expect(setIsDirty).toHaveBeenLastCalledWith(false));
  });

  it('does not ask on the page already shown', async () => {
    const user = userEvent.setup();
    renderDialog({
      mail: { trigger: 'step_started', recipient: 'applicant' },
      page: 'rule',
    });
    await screen.findByTestId('mail-rule-form');
    await user.click(screen.getByLabelText('Enabled'));
    vi.mocked(useModal().confirm).mockClear();
    await user.click(
      within(screen.getByTestId('step-notification-pages')).getByText('Rule'),
    );
    expect(useModal().confirm).not.toHaveBeenCalled();
    expect(screen.getByTestId('mail-rule-form')).toBeInTheDocument();
  });

  it('shows the previews only to whoever may not change the call', async () => {
    renderDialog(
      { mail: { trigger: 'step_started', recipient: 'applicant' } },
      { is_staff: false, permissions: [] },
    );
    expect(
      await screen.findByTestId('step-notification-preview'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('step-notification-pages')).toBeNull();
    await userEvent.click(screen.getByTestId('step-notifications-back'));
    await screen.findByTestId('step-notifications-list');
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'See the mail' }),
      ).toHaveLength(2),
    );
    expect(screen.queryByRole('button', { name: 'Edit the rule' })).toBeNull();
    expect(screen.queryByTestId('step-notifications-add')).toBeNull();
  });
});
