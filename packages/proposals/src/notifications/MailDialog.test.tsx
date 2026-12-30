import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsNotificationMailTypesList,
  proposalProtectedCallsNotificationPreviewRetrieve,
} from 'waldur-js-client';

import { MailDialog } from './MailDialog';

const show = (target: object, preview: object) => {
  vi.mocked(
    proposalProtectedCallsNotificationPreviewRetrieve,
  ).mockResolvedValue({ data: preview } as any);
  renderWithProviders(
    <MailDialog
      resolve={{ callUuid: 'call', target, title: 'Round report due' }}
      wordingAction={<button type="button">Edit</button>}
    />,
  );
};

const PREVIEW = {
  key: 'round_report_requested',
  label: 'Round report requested',
  subject: 'Report due in 7 days',
  html: '<p>Hello</p>',
};

describe('MailDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(
      proposalProtectedCallsNotificationMailTypesList,
    ).mockResolvedValue({ data: [{ key: 'round_report_requested' }] } as any);
  });

  it('shows the mail of the event, under the name it was opened by', async () => {
    show(
      { event: 'round_report_due', mailType: 'round_report_requested' },
      PREVIEW,
    );
    expect(await screen.findByText('Report due in 7 days')).toBeInTheDocument();
    expect(screen.getByText('Round report due')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Edit' }),
    ).toBeInTheDocument();
    expect(
      proposalProtectedCallsNotificationPreviewRetrieve,
    ).toHaveBeenCalledWith({
      path: { uuid: 'call' },
      query: {
        event: 'round_report_due',
        mail_type: 'round_report_requested',
        variant: '',
      },
    });
  });

  it('has no way to the wording of a mail no call words', async () => {
    show(
      { event: 'offering_team_digest' },
      { ...PREVIEW, key: 'offering_team_digest' },
    );
    expect(await screen.findByText('Report due in 7 days')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(
      proposalProtectedCallsNotificationPreviewRetrieve,
    ).toHaveBeenCalledWith({
      path: { uuid: 'call' },
      query: { event: 'offering_team_digest' },
    });
  });
});
