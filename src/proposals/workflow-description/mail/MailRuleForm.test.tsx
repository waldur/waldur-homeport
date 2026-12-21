import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as sdk from 'waldur-js-client';

import { DrawerProvider } from '@/drawer/DrawerContext';
import { renderWithProviders } from '@/test/harness';

import { daysBeforeLabel, triggerLabel } from './labels';
import { RuleForm } from './MailRuleForm';

// The SDK is mocked for every test (test/setupTests.js).

const step = {
  uuid: 'step-uuid',
  key: 'award_response',
  name: 'Award response',
  completer: 'applicant',
} as any;
const rule = {
  uuid: 'rule-uuid',
  workflow_step: 'step-uuid',
  step: 'award_response',
  trigger: 'step_started',
  recipient: 'call_managers',
  days_before: null,
  is_enabled: true,
  notified_proposal_roles: [],
  proposal_role: null,
  proposal_role_name: null,
} as any;

/** The form in a dialog: its footer holds what the form puts there. */
const Dialog = ({
  withRule = true,
  recipient,
  onDone = () => undefined,
  onDirtyChange = () => undefined,
}: {
  withRule?: boolean;
  recipient?: string;
  onDone?(saved?: string): void;
  onDirtyChange?(dirty: boolean): void;
}) => {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <RuleForm
        callUuid="call-uuid"
        step={step}
        rule={
          withRule ? { ...rule, ...(recipient && { recipient }) } : undefined
        }
        footerSlot={slot}
        onDone={onDone}
        onDirtyChange={onDirtyChange}
      />
      <footer data-testid="footer">
        <div ref={setSlot} />
      </footer>
    </>
  );
};

const renderDialog = (props = {}) =>
  renderWithProviders(
    <DrawerProvider>
      <Provider store={configureStore()({ tables: {} })}>
        <Dialog {...props} />
      </Provider>
    </DrawerProvider>,
  );

describe('RuleForm', () => {
  beforeEach(() => {
    vi.mocked(sdk.rolesList).mockResolvedValue({ data: [] } as any);
    vi.mocked(sdk.proposalProtectedCallsProposalRolesList).mockResolvedValue({
      data: [],
    } as any);
  });

  it('puts Save and Cancel in the footer, Save waiting for a change', async () => {
    renderDialog();
    expect(await screen.findByTestId('mail-rule-form')).toBeInTheDocument();
    expect(screen.getByText('Event')).toBeVisible();
    expect(screen.getByText('Audience')).toBeVisible();
    const footer = screen.getByTestId('footer');
    const save = within(footer).getByTestId('mail-rule-save');
    expect(save).toBeVisible();
    expect(save).toBeDisabled();
    expect(
      within(footer).getByRole('button', { name: 'Cancel' }),
    ).toBeVisible();
  });

  it('is done with nothing saved on Cancel', async () => {
    const onDone = vi.fn();
    renderDialog({ onDone });
    await userEvent.click(
      await within(screen.getByTestId('footer')).findByRole('button', {
        name: 'Cancel',
      }),
    );
    expect(onDone).toHaveBeenCalledWith();
  });

  it('says when it holds a change not saved', async () => {
    const onDirtyChange = vi.fn();
    renderDialog({ onDirtyChange });
    await userEvent.click(await screen.findByLabelText('Enabled'));
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));
  });

  it('saves the extra addresses, each a copy of its own for a team audience', async () => {
    const update = vi
      .mocked(sdk.callWorkflowStepNotificationRulesPartialUpdate)
      .mockResolvedValue({ data: rule } as any);
    renderDialog();
    const field = await screen.findByRole('textbox', {
      name: 'Extra email addresses',
    });
    expect(
      screen.getByText(/each receive their own copy of the mail/),
    ).toBeInTheDocument();
    await userEvent.type(field, 'office@example.org, hosting@example.org');
    await userEvent.click(
      within(screen.getByTestId('footer')).getByTestId('mail-rule-save'),
    );
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        path: { uuid: 'rule-uuid' },
        body: expect.objectContaining({
          extra_emails: 'office@example.org, hosting@example.org',
        }),
      }),
    );
  });

  it('says the addresses are copied on the mail to the applicant', async () => {
    renderDialog({ recipient: 'applicant' });
    await screen.findByRole('textbox', { name: 'Extra email addresses' });
    expect(
      await screen.findByText(/copied \(Cc\) on the mail to the applicant/),
    ).toBeInTheDocument();
  });

  it('refuses an address that is not one, naming it', async () => {
    renderDialog();
    const field = await screen.findByRole('textbox', {
      name: 'Extra email addresses',
    });
    await userEvent.type(field, 'office@example.org, office');
    await userEvent.tab();
    expect(
      await screen.findByText('Invalid email: office'),
    ).toBeInTheDocument();
  });

  it('refuses a list too long rather than cutting it short', async () => {
    renderDialog();
    const field = await screen.findByRole('textbox', {
      name: 'Extra email addresses',
    });
    const list = Array.from(
      { length: 40 },
      (_, index) => `office${index}@example.org`,
    ).join(', ');
    await userEvent.click(field);
    await userEvent.paste(list);
    await userEvent.tab();
    expect(field).toHaveValue(list);
    expect(
      await screen.findByText('Must be 640 characters or less.'),
    ).toBeInTheDocument();
  });

  it('shows the refusal of the backend on the field', async () => {
    vi.mocked(
      sdk.callWorkflowStepNotificationRulesPartialUpdate,
    ).mockRejectedValue({
      status: 400,
      data: { extra_emails: ['Invalid email address: a@b.c-'] },
    });
    renderDialog();
    const field = await screen.findByRole('textbox', {
      name: 'Extra email addresses',
    });
    await userEvent.type(field, 'a@b.c-');
    await userEvent.click(
      within(screen.getByTestId('footer')).getByTestId('mail-rule-save'),
    );
    // On the field, and in the notice over the form.
    expect(
      await screen.findAllByText('Invalid email address: a@b.c-'),
    ).toHaveLength(2);
  });

  it('adds a rule from a form with an enabled Save', async () => {
    renderDialog({ withRule: false });
    const save = await within(screen.getByTestId('footer')).findByTestId(
      'mail-rule-save',
    );
    expect(save).toBeVisible();
    expect(save).toBeEnabled();
    expect(save).toHaveTextContent('Add rule');
  });
});

describe('days before', () => {
  it('is singular for one day', () => {
    expect(daysBeforeLabel(1)).toBe('1 day before');
    expect(daysBeforeLabel(3)).toBe('3 days before');
    expect(triggerLabel('deadline_approaching', 1)).toBe(
      'Deadline approaching (1 day before)',
    );
  });
});
