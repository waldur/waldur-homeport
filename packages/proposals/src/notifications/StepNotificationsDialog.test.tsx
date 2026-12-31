import { renderWithProviders } from '@/test/harness';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { DirtyFormContext, useModal } from 'waldur-ui';

import { mailPreviewsKey } from './queries';
import { StepNotificationsDialog } from './StepNotificationsDialog';

// The SDK is mocked for every test (test/setupTests.js).

// The row menus open: their entries are plain buttons.
vi.mock('waldur-table/src/ActionsDropdown', () => ({
  ActionsDropdown: ({ children }) => <div>{children}</div>,
}));
vi.mock('../../../ui/src/Menu/MenuActionItem', () => ({
  MenuActionItem: ({ label, action }) => (
    <button type="button" onClick={action}>
      {label}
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

vi.mock('./MailCustomisePane', () => ({
  MailCustomisePane: ({ mailKey, defaultScope, portalWordingLink }) => (
    <div data-testid="editor">
      {`${mailKey} for the ${defaultScope}`}
      {portalWordingLink}
    </div>
  ),
}));

const setIsDirty = vi.fn();

const renderDialog = (resolve = {}, props = {}) =>
  renderWithProviders(
    <Provider store={createTablesStore()}>
      <DirtyFormContext.Provider value={{ setIsDirty }}>
        <StepNotificationsDialog
          resolve={{
            callUuid: 'call-uuid',
            stepKey: 'response_to_reviews',
            stepName: 'Response to reviews',
            ...resolve,
          }}
          canEdit
          {...props}
        />
      </DirtyFormContext.Provider>
    </Provider>,
  );

describe('StepNotificationsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(sdk.callWorkflowStepNotificationRulesList).mockResolvedValue({
      data: [startRule, deadlineRule],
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

  describe('on a step mailing two evaluator roles on one event', () => {
    const roleRule = (role: string, enabled: boolean) => ({
      ...startRule,
      uuid: `${role}-rule`,
      recipient: 'proposal_role',
      proposal_role: `${role}-uuid`,
      proposal_role_name: role,
      is_enabled: enabled,
    });
    const mail = { trigger: 'step_started', recipient: 'proposal_role' };

    beforeEach(() => {
      vi.mocked(sdk.callWorkflowStepNotificationRulesList).mockResolvedValue({
        data: [roleRule('chair', true), roleRule('expert', false)],
      } as any);
      vi.mocked(sdk.proposalProtectedCallsProposalRolesList).mockResolvedValue({
        data: [
          { uuid: 'chair-uuid', key: 'chair', name: 'Chair' },
          { uuid: 'expert-uuid', key: 'expert', name: 'Expert' },
        ],
      } as any);
    });

    it.each([
      ['chair', true],
      ['expert', false],
    ])('opens the rule of the %s', async (role, enabled) => {
      renderDialog({ mail: { ...mail, proposalRole: role }, page: 'rule' });
      await screen.findByTestId('mail-rule-form');
      const box = screen.getByLabelText('Enabled');
      if (enabled) expect(box).toBeChecked();
      else expect(box).not.toBeChecked();
    });

    it('lists the rules when it cannot tell which one is meant', async () => {
      renderDialog({ mail: { ...mail, proposalRole: 'gone' }, page: 'rule' });
      expect(
        await screen.findByTestId('step-notifications-list'),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('mail-rule-form')).toBeNull();
    });
  });

  it('opens on the rule it is given, on the page asked for', async () => {
    renderDialog({ rule: 'deadline-rule', page: 'rule' });
    expect(
      await screen.findByText('Deadline approaching (3 days before)', {
        exact: false,
      }),
    ).toBeVisible();
    expect(
      await screen.findByLabelText('Days before the deadline'),
    ).toHaveValue(3);
  });

  it("keeps the rule's form while its evaluator roles cannot be read", async () => {
    vi.mocked(sdk.proposalProtectedCallsProposalRolesList).mockRejectedValue(
      new Error('502'),
    );
    renderDialog({ rule: 'deadline-rule', page: 'rule' });
    const form = await screen.findByTestId('mail-rule-form');
    // Time for the roles to fail: the form is neither replaced nor asks again.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.getByTestId('mail-rule-form')).toBe(form);
    expect(
      vi.mocked(sdk.proposalProtectedCallsProposalRolesList).mock.calls.length,
    ).toBe(1);
  });

  it('lists the rules when the one it is given is gone', async () => {
    renderDialog({ rule: 'deleted-rule' });
    expect(await screen.findByTestId('step-notifications-list')).toBeVisible();
  });

  it('opens on a new rule', async () => {
    renderDialog({ adding: true });
    expect(
      await screen.findByRole('button', { name: 'Add rule' }),
    ).toBeEnabled();
    expect(screen.queryByTestId('step-notifications-list')).toBeNull();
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
    renderDialog(
      { mail: { trigger: 'deadline_approaching', recipient: 'applicant' } },
      {
        rounds: [
          { uuid: 'spring', name: 'Spring round' },
          { uuid: 'autumn', name: 'Autumn round' },
        ],
      },
    );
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

  it("words the step's mail, for the step first", async () => {
    renderDialog(
      {
        mail: { trigger: 'step_started', recipient: 'applicant' },
        page: 'wording',
      },
      { portalWordingLink: <a href="/portal">The portal's</a> },
    );
    expect(await screen.findByTestId('editor')).toHaveTextContent(
      'workflow_step_event:applicant for the step',
    );
    expect(screen.getByRole('link', { name: "The portal's" })).toBeVisible();
  });

  it('waits for the mail in its new wording on coming back', async () => {
    const user = userEvent.setup();
    const preview = vi.mocked(
      sdk.proposalProtectedCallsNotificationPreviewRetrieve,
    );
    const mail = (subject: string) => ({
      data: { key: 'workflow_step_event:applicant', subject, html: '' },
    });
    preview.mockResolvedValue(mail('As it was') as any);
    const { queryClient } = renderDialog({
      mail: { trigger: 'step_started', recipient: 'applicant' },
      page: 'preview',
    });
    expect(await screen.findByText('As it was')).toBeVisible();
    const pages = within(screen.getByTestId('step-notification-pages'));
    await user.click(pages.getByText('Wording'));
    await screen.findByTestId('editor');

    let answer: (value: object) => void;
    preview.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }) as any,
    );
    // As the editor does once it saved.
    queryClient.invalidateQueries({ queryKey: mailPreviewsKey('call-uuid') });
    await user.click(pages.getByText('Preview'));
    expect(screen.queryByText('As it was')).toBeNull();
    answer(mail('Reworded'));
    expect(await screen.findByText('Reworded')).toBeVisible();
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
      { canEdit: false },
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
