import { renderWithProviders } from '@/test/harness';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentProps } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsNotificationMailTypesList,
  proposalProtectedCallsNotificationSettingsList,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { AlwaysSentTable } from './AlwaysSentTable';

const mail = (event: string, mail_types: string[], extra = {}) => ({
  task: event,
  event,
  audience: ['applicant'],
  mail_types,
  customised: false,
  switched_off: [],
  ...extra,
});

const MAILS = [
  mail('changes_submitted', ['workflow_step_event:call_team']),
  mail('evaluator_role_changed', [
    'proposal_role_assigned',
    'proposal_role_revoked',
  ]),
  mail('round_report_requested', ['round_report_requested'], {
    customised: true,
  }),
  mail('round_report_due', ['round_report_requested'], { customised: true }),
  mail('pool_invitation', ['reviewer_invitation']),
  mail('offering_team_digest', []),
];

const SETTINGS = [
  'proposal_role_assigned',
  'proposal_role_revoked',
  'round_report_requested',
  'reviewer_invitation',
].map((mail_type) => ({
  mail_type,
  is_enabled: true,
  enabled_by_portal: true,
}));

const show = (props: Partial<ComponentProps<typeof AlwaysSentTable>> = {}) =>
  renderWithProviders(
    <Provider store={createTablesStore()}>
      <AlwaysSentTable
        mails={MAILS as any}
        callUuid="call"
        canEdit
        {...props}
      />
    </Provider>,
  );

const rowOf = (name: string) =>
  screen.findByRole('row', { name: new RegExp(`^${name}`) });

describe('AlwaysSentTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProtectedCallsNotificationSettingsList).mockResolvedValue(
      {
        data: SETTINGS,
      } as any,
    );
    vi.mocked(
      proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({
      data: [
        'workflow_step_event:call_team',
        'proposal_role_assigned',
        'proposal_role_revoked',
        'round_report_requested',
      ].map((key) => ({ key })),
    } as any);
  });

  it('opens each mail by its event, also one no call words', async () => {
    const onOpen = vi.fn();
    show({ onOpen });
    const open = async (row: string, button = 'Mail') => {
      await userEvent.click(
        within(await rowOf(row)).getByRole('button', { name: button }),
      );
      return onOpen.mock.lastCall;
    };
    expect(await open('Changes submitted')).toEqual([
      {
        event: 'changes_submitted',
        mailType: 'workflow_step_event',
        variant: 'call_team',
      },
      'Changes submitted',
    ]);
    expect(await open('Evaluator role', 'Role taken away')).toEqual([
      {
        event: 'evaluator_role_changed',
        mailType: 'proposal_role_revoked',
        variant: '',
      },
      'Evaluator role given or taken away: Role taken away',
    ]);
    // The two reports share a mail type: the event tells them apart.
    expect((await open('Round report due'))[0]).toMatchObject({
      event: 'round_report_due',
      mailType: 'round_report_requested',
    });
    const [target] = await open('Daily digest');
    expect(target).toEqual({ event: 'offering_team_digest' });
  });

  it('says whose wording each mail has', async () => {
    show({ showWording: true });
    expect(
      await within(await rowOf('Round report due')).findByText('Customized'),
    ).toBeInTheDocument();
    expect(
      within(await rowOf('Changes submitted')).getByText('Default'),
    ).toBeInTheDocument();
    for (const name of ['Daily digest', 'Reviewer pool invitation']) {
      expect(
        await within(await rowOf(name)).findByText('Worded by the portal'),
      ).toBeInTheDocument();
    }
  });

  it('tells of a switch two mails share', async () => {
    show();
    const row = await rowOf('Round report due');
    await userEvent.hover(
      await within(row).findByRole('button', { name: 'Help' }),
    );
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Switches "Round report requested" as well.',
    );
  });

  it('only describes the mail without a call', async () => {
    show({
      callUuid: undefined,
      mails: [mail('round_report_due', ['x'], { switched_off: ['x'] })] as any,
    });
    expect(
      within(await rowOf('Round report due')).getByText('Switched off'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(
      proposalProtectedCallsNotificationSettingsList,
    ).not.toHaveBeenCalled();
  });
});
