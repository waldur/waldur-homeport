import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProtectedCallsNotifyProposals } from 'waldur-js-client';

import { useModal } from '@/modal/actions';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { NotifyProposalsDialog } from './NotifyProposalsDialog';

const render = (resolve = {}) =>
  renderWithProviders(
    <NotifyProposalsDialog
      resolve={{
        callUuid: 'call-1',
        proposalUuids: ['p1', 'p2'],
        ...resolve,
      }}
    />,
  );

describe('NotifyProposalsDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends the message to the chosen recipients of the selected proposals', async () => {
    vi.mocked(proposalProtectedCallsNotifyProposals).mockResolvedValue({
      data: { proposals_notified: 2, skipped_proposals: [] },
    } as any);
    render();
    const user = userEvent.setup();

    await user.click(screen.getByLabelText(/The whole proposal team/));
    expect(
      screen.getByText('Message the teams of 2 proposals'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Subject/), 'Missing annex');
    await user.type(screen.getByLabelText(/Message/), 'Please upload it.');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() =>
      expect(proposalProtectedCallsNotifyProposals).toHaveBeenCalledWith({
        path: { uuid: 'call-1' },
        body: {
          proposal_uuids: ['p1', 'p2'],
          recipients: 'team',
          subject: 'Missing annex',
          body: 'Please upload it.',
        },
      }),
    );
    await waitFor(() =>
      expect(useNotify().showSuccess).toHaveBeenCalledWith(
        'The message is being sent to the teams of 2 proposals.',
      ),
    );
  });

  it.each([
    [
      undefined,
      'Message the team of 1 proposal',
      'The message is being sent to the team of 1 proposal.',
    ],
    [
      'Lattice QCD',
      'Message the team of Lattice QCD',
      'The message is being sent to the team of Lattice QCD.',
    ],
  ])(
    'names the team of one proposal (%s) in the title and the toast',
    async (proposalName, title, sent) => {
      vi.mocked(proposalProtectedCallsNotifyProposals).mockResolvedValue({
        data: { proposals_notified: 1, skipped_proposals: [] },
      } as any);
      render({ proposalUuids: ['p1'], proposalName });
      const user = userEvent.setup();
      await user.click(screen.getByLabelText(/The whole proposal team/));
      expect(screen.getByText(title)).toBeInTheDocument();
      await user.type(screen.getByLabelText(/Subject/), 'Annex');
      await user.type(screen.getByLabelText(/^Message/), 'Upload it.');
      await user.click(screen.getByRole('button', { name: 'Send' }));
      await waitFor(() =>
        expect(useNotify().showSuccess).toHaveBeenCalledWith(sent),
      );
    },
  );

  it('addresses the applicant unless told otherwise', () => {
    render();
    expect(screen.getByLabelText(/The applicant/)).toBeChecked();
  });

  it('says which proposals were not sent and why', async () => {
    vi.mocked(proposalProtectedCallsNotifyProposals).mockResolvedValue({
      data: {
        proposals_notified: 1,
        skipped_proposals: [
          {
            proposal_uuid: 'p2',
            proposal_name: 'Lattice QCD',
            reason: 'Nobody it is addressed to receives mail.',
          },
        ],
      },
    } as any);
    render();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/Subject/), 'Annex');
    await user.type(screen.getByLabelText(/Message/), 'Upload it.');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(
      await screen.findByText('Not sent for 1 proposal'),
    ).toBeInTheDocument();
    expect(screen.getByText('Lattice QCD')).toBeInTheDocument();
    expect(
      screen.getByText('Nobody it is addressed to receives mail.'),
    ).toBeInTheDocument();
    expect(useNotify().showSuccess).toHaveBeenCalledWith(
      'The message is being sent to the applicants of 1 proposal.',
    );
    // Stays open for the list to be read.
    expect(useModal().closeDialog).not.toHaveBeenCalled();
  });

  it('writes to the reviewers when they are chosen, and says so', async () => {
    vi.mocked(proposalProtectedCallsNotifyProposals).mockResolvedValue({
      data: { proposals_notified: 2, skipped_proposals: [] },
    } as any);
    render();
    const user = userEvent.setup();
    expect(
      screen.getByText('Message the applicants of 2 proposals'),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText(/The reviewers/));
    expect(
      screen.getByText('Message the reviewers of 2 proposals'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The applicants do not see a message to the reviewers.'),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Subject/), 'Deadline moved');
    await user.type(screen.getByLabelText(/^Message/), 'A week later.');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() =>
      expect(useNotify().showSuccess).toHaveBeenCalledWith(
        'The message is being sent to the reviewers of 2 proposals.',
      ),
    );
    expect(proposalProtectedCallsNotifyProposals).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ recipients: 'reviewers' }),
      }),
    );
    expect(useModal().closeDialog).toHaveBeenCalled();
  });

  it('names a single proposal', async () => {
    render({ proposalUuids: ['p1'], proposalName: 'Lattice QCD' });
    await userEvent.click(screen.getByLabelText(/The reviewers/));
    expect(
      screen.getByText('Message the reviewers of Lattice QCD'),
    ).toBeInTheDocument();
  });

  it('says why a refused message was not sent, without the status line', async () => {
    // The shape the API client's interceptor gives a DRF refusal: the body's
    // items spread onto the error, beside the response envelope.
    vi.mocked(proposalProtectedCallsNotifyProposals).mockRejectedValue({
      0: 'Mail to applicants is switched off on this site.',
      status: 400,
      statusText: 'Bad Request',
      response: { status: 400 },
    });
    render();
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/Subject/), 'Annex');
    await user.type(screen.getByLabelText(/Message/), 'Upload it.');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() =>
      expect(useNotify().showError).toHaveBeenCalledWith(
        'Unable to send the message. Mail to applicants is switched off on this site.',
      ),
    );
    expect(useNotify().showErrorResponse).not.toHaveBeenCalled();
  });
});
