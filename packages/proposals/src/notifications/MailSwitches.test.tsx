import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsNotificationSettingsList,
  proposalProtectedCallsNotificationSettingsSet,
} from 'waldur-js-client';

import { MailSwitches, MailSwitchesError } from './MailSwitches';

const setting = (mail_type: string, extra = {}) => ({
  mail_type,
  label: `Label of ${mail_type}`,
  audience: 'applicant',
  is_enabled: true,
  enabled_by_portal: true,
  updated_by_name: null,
  modified: null,
  ...extra,
});

const show = (mail_types: string[], settings: object[], canEdit = true) => {
  vi.mocked(proposalProtectedCallsNotificationSettingsList).mockResolvedValue({
    data: settings,
  } as any);
  renderWithProviders(
    <MailSwitches
      callUuid="call"
      row={{ mail_types } as any}
      rowName="Proposal withdrawn"
      canEdit={canEdit}
    />,
  );
};

/** What the row's question mark explains. */
const help = async () => {
  await userEvent.hover(screen.getByRole('button', { name: 'Help' }));
  return screen.findByRole('tooltip');
};

describe('MailSwitches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProtectedCallsNotificationSettingsSet).mockResolvedValue({
      data: {},
    } as any);
  });

  it('switches the mail off for the call', async () => {
    show(['proposal_withdrawn'], [setting('proposal_withdrawn')]);
    const control = await screen.findByRole('checkbox', {
      name: 'Send: Proposal withdrawn',
    });
    expect(control).toBeChecked();
    await userEvent.click(control);
    expect(proposalProtectedCallsNotificationSettingsSet).toHaveBeenCalledWith({
      path: { uuid: 'call' },
      body: { mail_type: 'proposal_withdrawn', is_enabled: false },
    });
  });

  it('names each mail of a row that holds several', async () => {
    show(
      ['proposal_role_assigned', 'proposal_role_revoked'],
      [
        setting('proposal_role_assigned'),
        setting('proposal_role_revoked', { is_enabled: false }),
      ],
    );
    expect(
      await screen.findByRole('checkbox', {
        name: 'Role given',
      }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Role taken away' }),
    ).not.toBeChecked();
  });

  it('shows a mail the portal has off as off, whatever the call says', async () => {
    show(
      ['proposal_withdrawn'],
      [setting('proposal_withdrawn', { enabled_by_portal: false })],
    );
    const control = await screen.findByRole('checkbox');
    expect(control).not.toBeChecked();
    expect(control).toBeDisabled();
    expect(await help()).toHaveTextContent(
      'Switched off for the whole portal, so it is not sent on any call.',
    );
  });

  it('only shows the state to whoever cannot change the call', async () => {
    show(['proposal_withdrawn'], [setting('proposal_withdrawn')], false);
    expect(await screen.findByRole('checkbox')).toBeDisabled();
  });

  it('offers to try again when the settings cannot be read', async () => {
    vi.mocked(proposalProtectedCallsNotificationSettingsList)
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue({ data: [setting('proposal_withdrawn')] } as any);
    const row = { mail_types: ['proposal_withdrawn'] } as any;
    renderWithProviders(
      <>
        <MailSwitchesError callUuid="call" />
        {['A', 'B'].map((name) => (
          <MailSwitches
            key={name}
            callUuid="call"
            row={row}
            rowName={name}
            canEdit
          />
        ))}
      </>,
    );
    // Once, not in every row.
    await userEvent.click(
      await screen.findByRole('button', { name: 'Try again' }),
    );
    expect(await screen.findAllByRole('checkbox')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('has no switch for a mail no call may switch off', async () => {
    show(['workflow_step_event:applicant'], [setting('proposal_withdrawn')]);
    expect(await screen.findByText('Always')).toBeInTheDocument();
    expect(await help()).toHaveTextContent(/so every call sends it/);
  });
});
