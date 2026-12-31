import { renderWithProviders } from '@/test/harness';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsNotificationMailTypesList,
  proposalProtectedCallsNotificationPreviewRetrieve,
} from 'waldur-js-client';
import { useModal } from 'waldur-ui';

import { MailDialog, MailDialogProps } from './MailDialog';

vi.mock('./MailCustomisePane', () => ({
  MailCustomisePane: ({ mailKey, onDirtyChange }) => (
    <button type="button" onClick={() => onDirtyChange(true)}>
      {`Edit ${mailKey}`}
    </button>
  ),
}));

const show = (
  target: object,
  preview: object,
  props: Partial<MailDialogProps> = {
    wordingAction: <button type="button">Edit</button>,
  },
  page?: 'wording',
) => {
  vi.mocked(
    proposalProtectedCallsNotificationPreviewRetrieve,
  ).mockResolvedValue({ data: preview } as any);
  renderWithProviders(
    <MailDialog
      resolve={{ callUuid: 'call', target, title: 'Round report due', page }}
      {...props}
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

  describe('worded in the dialog', () => {
    const REPORT = {
      event: 'round_report_due',
      mailType: 'round_report_requested',
    };
    const pages = async () =>
      within(await screen.findByTestId('mail-dialog-pages'));

    it('goes from the preview to the wording', async () => {
      show(REPORT, PREVIEW, { canWord: true });
      expect(await screen.findByText('Report due in 7 days')).toBeVisible();
      await userEvent.click((await pages()).getByText('Wording'));
      expect(
        await screen.findByRole('button', {
          name: 'Edit round_report_requested',
        }),
      ).toBeVisible();
      // The wording's own buttons take the footer.
      expect(
        within(screen.getByTestId('modal-footer')).queryByRole('button', {
          name: 'Close',
        }),
      ).toBeNull();
    });

    it('waits for the mail in its new wording on coming back', async () => {
      show(REPORT, PREVIEW, { canWord: true });
      expect(await screen.findByText('Report due in 7 days')).toBeVisible();
      await userEvent.click((await pages()).getByText('Wording'));

      let answer: (value: object) => void;
      vi.mocked(
        proposalProtectedCallsNotificationPreviewRetrieve,
      ).mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        }) as any,
      );
      await userEvent.click((await pages()).getByText('Preview'));
      expect(screen.queryByText('Report due in 7 days')).toBeNull();
      answer({ data: { ...PREVIEW, subject: 'Reworded' } });
      expect(await screen.findByText('Reworded')).toBeVisible();
    });

    it('asks before leaving a wording not saved', async () => {
      show(REPORT, PREVIEW, { canWord: true }, 'wording');
      await userEvent.click(
        await screen.findByRole('button', {
          name: 'Edit round_report_requested',
        }),
      );
      await userEvent.click((await pages()).getByText('Preview'));
      await waitFor(() =>
        expect(useModal().confirm).toHaveBeenCalledWith(
          'Discard your changes?',
          expect.any(String),
        ),
      );
    });

    it('opens on the wording without rendering a preview first', async () => {
      show(REPORT, PREVIEW, { canWord: true }, 'wording');
      expect(
        await screen.findByRole('button', {
          name: 'Edit round_report_requested',
        }),
      ).toBeVisible();
      expect(
        proposalProtectedCallsNotificationPreviewRetrieve,
      ).not.toHaveBeenCalled();
    });

    it.each([
      ['a mail no call words', { event: 'offering_team_digest' }, true],
      ['whoever may not change the call', REPORT, false],
    ])('has only the preview for %s', async (_, target, canWord) => {
      show(target, PREVIEW, { canWord }, 'wording');
      expect(await screen.findByText('Report due in 7 days')).toBeVisible();
      expect(screen.queryByTestId('mail-dialog-pages')).toBeNull();
    });
  });
});
