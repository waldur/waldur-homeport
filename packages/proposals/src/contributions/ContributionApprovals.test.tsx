import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { proposalProposalsReturnContribution } from 'waldur-js-client';

import { awaitsApproval, questionNotes } from './approvals';
import {
  ApproveContributionActions,
  ContributionApprovals,
} from './ContributionApprovals';
import { ReturnContributionDialog } from './ReturnContributionDialog';

const approval = (extra: object = {}) => ({
  uuid: 'approval-1',
  status: 'pending',
  is_own: false,
  is_current: true,
  approver_uuid: null,
  approver_name: 'Reviewer 2',
  comment: '',
  question_comments: [],
  due_at: null,
  decided_at: null,
  ...extra,
});

const returned = approval({
  uuid: 'approval-0',
  status: 'returned',
  is_current: false,
  comment: 'Say more about data.',
  decided_at: '2026-12-20T10:00:00Z',
  question_comments: [{ question_uuid: 'q1', comment: 'Too short.' }],
});

const contribution = (extra: object = {}) =>
  ({
    uuid: 'contribution-1',
    status: 'submitted',
    can_approve: false,
    approvals: [],
    ...extra,
  }) as any;

const QUESTIONS = [
  { uuid: 'q1', description: 'Excellence' },
  { uuid: 'q2', description: 'Impact' },
];

const show = (node: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      {node}
    </QueryClientProvider>,
  );

describe('ContributionApprovals', () => {
  it('shows how each approver answered and what was returned', () => {
    show(
      <ContributionApprovals
        contribution={contribution({
          approvals: [
            approval({ uuid: 'a', status: 'approved' }),
            approval({ uuid: 'b', is_own: true }),
            returned,
          ],
        })}
        questions={QUESTIONS}
      />,
    );
    expect(screen.getByText('1 of 2 approved')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Say more about data.')).toBeInTheDocument();
    expect(screen.getByText('Excellence')).toBeInTheDocument();
    expect(screen.getByText('Too short.')).toBeInTheDocument();
  });

  it('leaves what is to change now to the notice of the reopening', () => {
    show(
      <ContributionApprovals
        contribution={contribution({
          status: 'accepted',
          approvals: [returned],
          reopening: { is_being_revised: true, message: returned.comment },
        })}
      />,
    );
    expect(screen.queryByText('Say more about data.')).toBeNull();
  });

  it('shows nothing where there are no approvals', () => {
    show(<ContributionApprovals contribution={contribution()} />);
    expect(screen.queryByTestId('contribution-approvals')).toBeNull();
  });

  it('offers the answers only to whoever may give one', () => {
    const actions = (can_approve: boolean) => (
      <ApproveContributionActions
        proposal={{ uuid: 'proposal-1' } as any}
        contribution={contribution({ can_approve })}
        title="Consensus report"
        questions={QUESTIONS}
      />
    );
    show(actions(false));
    expect(screen.queryByRole('button')).toBeNull();
    show(actions(true));
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Return with comments' }),
    ).toBeEnabled();
  });
});

describe('approvals of a contribution', () => {
  it('waits only while the submitted version has one pending', () => {
    const active = { status: 'active' } as const;
    expect(
      awaitsApproval(contribution({ approvals: [approval()] }), active as any),
    ).toBe(true);
    expect(
      awaitsApproval(contribution({ approvals: [returned] }), active as any),
    ).toBe(false);
    expect(
      awaitsApproval(contribution({ approvals: [approval()] }), {
        status: 'completed',
      } as any),
    ).toBe(false);
  });

  it('notes the questions commented on while the report is revised', () => {
    const reopening = { is_being_revised: true, message: returned.comment };
    expect(
      questionNotes(contribution({ approvals: [returned], reopening })),
    ).toEqual({ q1: 'Too short.' });
    expect(questionNotes(contribution({ approvals: [returned] }))).toEqual({});
    // Reopened by the call managers since: the earlier comments are no
    // longer what is asked.
    expect(
      questionNotes(
        contribution({
          approvals: [returned],
          reopening: { is_being_revised: true, message: 'Fix the score.' },
        }),
      ),
    ).toEqual({});
  });
});

describe('ReturnContributionDialog', () => {
  beforeEach(() => {
    vi.mocked(proposalProposalsReturnContribution)
      .mockReset()
      .mockResolvedValue({} as any);
  });

  it('needs a comment, and sends those on single questions', async () => {
    const user = userEvent.setup();
    show(
      <ReturnContributionDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          contribution: contribution(),
          title: 'Consensus report',
          questions: QUESTIONS,
        }}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Return' }));
    expect(proposalProposalsReturnContribution).not.toHaveBeenCalled();
    await user.type(
      screen.getByLabelText(/What should change/),
      ' Say more about data. ',
    );
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByText('Impact'));
    await user.type(await screen.findByLabelText(/^Impact/), 'For whom?');
    await user.click(screen.getByRole('button', { name: 'Return' }));
    await waitFor(() =>
      expect(proposalProposalsReturnContribution).toHaveBeenCalledWith({
        path: { uuid: 'proposal-1' },
        body: {
          contribution_uuid: 'contribution-1',
          comment: 'Say more about data.',
          question_comments: [{ question_uuid: 'q2', comment: 'For whom?' }],
        },
      }),
    );
  });
});
