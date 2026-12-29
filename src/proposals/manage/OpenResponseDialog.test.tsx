import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsRoundsCompleteWorkflowStepForSelection,
  proposalProtectedCallsWorkflowStepsList,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { OpenResponseDialog } from './OpenResponseDialog';
import { makeProposalsBulkActions } from './ProposalsBulkActions';

const complete = vi.mocked(
  proposalProtectedCallsRoundsCompleteWorkflowStepForSelection,
);

const review = {
  uuid: 'step-review',
  key: 'scientific_review',
  name: 'Scientific review',
  is_enabled: true,
  allowed_outcomes: ['reviewed'],
};
const response = {
  uuid: 'step-response',
  key: 'response_to_reviews',
  name: 'Response to reviews',
  is_enabled: true,
};

const proposal = (uuid: string, name: string, values = {}) => ({
  uuid,
  name,
  round: { uuid: 'round-1' },
  workflow_step: 'scientific_review',
  ...values,
});

const opened = (uuid: string, name: string) => ({
  proposal_uuid: uuid,
  proposal_name: name,
  status: 'decided',
  detail: 'Completed. Response to reviews started.',
  proposal_state: 'in_review',
  current_step_name: 'Response to reviews',
});

const renderDialog = (proposals, refetch = vi.fn()) =>
  renderWithProviders(
    <OpenResponseDialog
      resolve={
        {
          callUuid: 'call-1',
          steps: { review, response },
          proposals,
          refetch,
        } as any
      }
    />,
  );

const submit = () =>
  userEvent.setup().click(screen.getByRole('button', { name: 'Confirm' }));

describe('OpenResponseDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens the response in 7 days by default and lists each result with its reason', async () => {
    complete.mockResolvedValue({
      data: {
        results: [
          opened('p1', 'Lattice QCD'),
          {
            ...opened('p2', ''),
            status: 'refused',
            detail: 'Not at this step.',
            current_step_name: '',
          },
          {
            ...opened('p3', 'Protein folding'),
            detail: 'Completed. The next step waits.',
            current_step_name: 'Technical assessment',
          },
        ],
      },
    } as any);
    const refetch = vi.fn();
    renderDialog(
      [
        proposal('p1', 'Lattice QCD'),
        proposal('p2', 'Climate model', { workflow_step: 'admin' }),
        proposal('p3', 'Protein folding'),
      ],
      refetch,
    );
    await submit();

    for (const name of [
      /^Lattice QCD Opened/,
      /^Climate model Refused Not at this step\./,
      /^Protein folding Not opened Completed/,
    ]) {
      expect(await screen.findByRole('row', { name })).toBeInTheDocument();
    }

    const { path, body } = complete.mock.calls[0][0];
    expect(path).toEqual({ uuid: 'call-1', obj_uuid: 'round-1' });
    expect(body).toMatchObject({
      step_uuid: 'step-review',
      outcome: 'reviewed',
      proposal_uuids: ['p1', 'p2', 'p3'],
    });
    const days = (new Date(body.due_at).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('sends each round on its own and keeps what was opened when a later one fails', async () => {
    complete
      .mockResolvedValueOnce({
        data: { results: [opened('p1', 'Lattice QCD')] },
      } as any)
      .mockRejectedValueOnce({ status: 500 });
    renderDialog([
      proposal('p1', 'Lattice QCD'),
      proposal('p2', 'Climate model', { round: { uuid: 'round-2' } }),
    ]);
    await submit();

    expect(await screen.findByText('Opened')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(
      complete.mock.calls.map(([options]) => options.path.obj_uuid),
    ).toEqual(['round-1', 'round-2']);
  });

  it('stays on the form when nothing was opened', async () => {
    complete.mockRejectedValue({ status: 500 });
    renderDialog([proposal('p1', 'Lattice QCD')]);
    await submit();

    await waitFor(() => expect(complete).toHaveBeenCalled());
    expect(
      await screen.findByRole('button', { name: 'Confirm' }),
    ).toBeInTheDocument();
  });
});

describe('the bulk menu', () => {
  const openMenu = async (rows, options = {}, steps = [review, response]) => {
    vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
      data: steps,
    } as any);
    const Actions = makeProposalsBulkActions({ uuid: 'call-1' } as any, {
      canCompleteSteps: true,
      canAssignReviewers: false,
      canExtendDeadlines: false,
      canExport: false,
      ...options,
    });
    renderWithProviders(<Actions rows={rows} refetch={vi.fn()} />);
    await waitFor(() =>
      expect(proposalProtectedCallsWorkflowStepsList).toHaveBeenCalled(),
    );
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /All actions/ }));
    await screen.findByText(/Message applicants or reviewers/);
  };
  const atReview = proposal('p1', 'Lattice QCD');
  const elsewhere = proposal('p2', 'Climate', { workflow_step: 'admin' });

  it('offers the action when a selected proposal is at the review', async () => {
    await openMenu([atReview, elsewhere]);
    expect(
      await screen.findByText('Open Response to reviews'),
    ).toBeInTheDocument();
  });

  it.each([
    ['no selected proposal is at the review', [elsewhere], {}, undefined],
    [
      'the user may not complete steps',
      [atReview],
      { canCompleteSteps: false },
      undefined,
    ],
    ['the call is archived', [atReview], { archived: true }, undefined],
    ['the call has no response step', [atReview], {}, [review]],
  ])('leaves the action out when %s', async (_, rows, options, steps) => {
    await openMenu(rows, options, steps as any);
    expect(screen.queryByText(/Open Response/)).not.toBeInTheDocument();
  });
});
