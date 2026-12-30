import '@testing-library/jest-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsPickAssessment,
  proposalProposalsStepChecklistResponsesList,
  proposalProposalsStepChecklistRetrieve,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';
import { ModalProvider } from 'waldur-ui';

import { ContributionsTable } from './ContributionsTable';

const row = (uuid: string, extra = {}) =>
  ({
    uuid,
    is_per_offering: true,
    is_additional: false,
    offering_name: 'HPC',
    offering_uuid: 'hpc',
    requested_offering_uuid: 'requested',
    status: 'submitted',
    outcome: 'accepted',
    stands: true,
    ...extra,
  }) as any;

const renderTable = (rows: any[], step = {}, permissions: any[] = []) => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(
    <Provider store={createTablesStore()}>
      <ModalProvider>
        <QueryClientProvider client={client}>
          <ContributionsTable
            proposal={{ uuid: 'p' } as any}
            step={
              {
                uuid: 's',
                status: 'completed',
                per_requested_offering: true,
                ...step,
              } as any
            }
            viewer={{ uuid: 'manager', permissions }}
            refetch={() => undefined}
            rows={rows}
            requestsByOffering={new Map()}
          />
        </QueryClientProvider>
      </ModalProvider>
    </Provider>,
  );
  return invalidate;
};

const openMenu = async (index = 0) => {
  const user = userEvent.setup();
  const buttons = await screen.findAllByRole('button', { name: /actions/i });
  await user.click(buttons[index]);
  return user;
};

describe('ContributionsTable', () => {
  it('tells additional assessments of one offering apart by author', async () => {
    renderTable([
      row('own'),
      row('first', {
        is_additional: true,
        contributor_uuid: 'bo',
        contributor_full_name: 'Bo Further',
      }),
      row('second', {
        is_additional: true,
        status: 'pending',
        contributor_uuid: 'cy',
        contributor_full_name: 'Cy Former',
      }),
    ]);
    expect(
      await screen.findByText('Submitted by Bo Further'),
    ).toBeInTheDocument();
    expect(screen.getByText('Additional assessment')).toBeInTheDocument();
    expect(
      screen.getByText('Additional assessment · Cy Former'),
    ).toBeInTheDocument();
  });

  it('asks for the pick and sends the one picked', async () => {
    vi.mocked(proposalProposalsPickAssessment).mockResolvedValue({
      data: {},
    } as any);
    const invalidate = renderTable(
      [
        row('own', { can_pick: true }),
        row('extra', { can_pick: true, is_additional: true, stands: false }),
      ],
      { status: 'active' },
    );
    expect(
      await screen.findByText('Pick the assessment that stands'),
    ).toBeInTheDocument();
    const user = await openMenu(1);
    await user.click(await screen.findByText('Pick this assessment'));
    // The confirmation is mocked: it is given at once.
    await vi.waitFor(() =>
      expect(proposalProposalsPickAssessment).toHaveBeenCalledWith({
        path: { uuid: 'p' },
        body: { contribution_uuid: 'extra' },
      }),
    );
    await vi.waitFor(() => expect(invalidate).toHaveBeenCalled());
  });

  it('marks the one picked and the one passed over', async () => {
    renderTable([
      row('own', { stands: false }),
      row('extra', { is_additional: true, is_picked: true }),
    ]);
    expect(await screen.findByText('Picked')).toBeInTheDocument();
    expect(screen.getByText('Not picked')).toBeInTheDocument();
    expect(
      screen.queryByText('Pick the assessment that stands'),
    ).not.toBeInTheDocument();
  });

  it('says that a submitted assessment still waits for an approval', async () => {
    renderTable(
      [row('own', { approvals: [{ is_current: true, status: 'pending' }] })],
      { status: 'active' },
    );
    expect(await screen.findByText('Awaiting approval')).toBeInTheDocument();
    expect(screen.getByText('Accepted')).toBeInTheDocument();
  });

  const open = {
    status: 'pending',
    outcome: '',
    can_fill: true,
    can_delegate: true,
  };

  it('keeps another team’s contribution locked until it is unlocked', async () => {
    renderTable([row('own', open)], { status: 'active' });
    const lock = await screen.findByTestId('contribution-locked');
    expect(lock).toHaveTextContent('Read-only: HPC’s team’s contribution');
    expect(
      screen.queryByRole('button', { name: 'Submit contribution' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /actions/i }),
    ).not.toBeInTheDocument();

    // The confirmation is mocked: it is given at once.
    await userEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(
      await screen.findByTestId('contribution-unlocked'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Submit contribution' }),
    ).toBeInTheDocument();
    await openMenu();
    expect(await screen.findByText('Hand on')).toBeInTheDocument();
  });

  it('asks the team itself for nothing first', async () => {
    renderTable([row('own', open)], { status: 'active' }, [
      { scope_type: 'offering', scope_uuid: 'hpc' },
    ]);
    expect(
      await screen.findByRole('button', { name: 'Submit contribution' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('contribution-locked')).not.toBeInTheDocument();
    await openMenu();
    expect(await screen.findByText('Hand on')).toBeInTheDocument();
    expect(screen.queryByText('Take back')).not.toBeInTheDocument();
  });

  it('offers whoever it is handed to to accept or decline', async () => {
    renderTable(
      [
        row('own', {
          status: 'pending',
          outcome: '',
          can_accept: true,
          delegate_uuid: 'manager',
        }),
      ],
      { status: 'active' },
    );
    await openMenu();
    expect(await screen.findByText('Accept')).toBeInTheDocument();
    expect(screen.getByText('Decline')).toBeInTheDocument();
  });

  const withForm = {
    status: 'active',
    step: 'technical_assessment',
    call_step_uuid: 'ta',
    checklist_status: { has_checklist: true, checklist_name: 'Assessment' },
  };
  const onTeam = [{ scope_type: 'offering', scope_uuid: 'hpc' }];

  it('shows the answers given in the form', async () => {
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockResolvedValue({
      data: [
        {
          uuid: 'own',
          answers: [
            {
              question_uuid: 'q',
              question_description: 'Does it fit?',
              question_type: 'text_input',
              answer_display: 'It does',
            },
          ],
        },
      ],
    } as any);
    renderTable([row('own')], withForm);
    await userEvent.click(
      (await screen.findAllByRole('button', { name: /^expand/i })).at(-1),
    );
    expect(await screen.findByText('Does it fit?:')).toBeInTheDocument();
    expect(screen.getByText('It does')).toBeInTheDocument();
  });

  it('opens the form in the row, instead of linking to the portal', async () => {
    vi.mocked(proposalProposalsStepChecklistResponsesList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
      data: {
        questions: [
          {
            uuid: 'q',
            description: 'Does it fit?',
            question_type: 'text_input',
            required: true,
          },
        ],
        completion: { is_completed: false, completion_percentage: 0 },
      },
    } as any);
    renderTable(
      [row('own', { ...open, unanswered_required_count: 1 })],
      withForm,
      onTeam,
    );
    const unanswered = '1 required questions of the form are unanswered';
    await vi.waitFor(() =>
      expect(screen.getByText(unanswered)).toBeInTheDocument(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Fill in form' }));
    expect(await screen.findByText('Does it fit?')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save answers' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(unanswered)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close form' }));
    expect(screen.queryByText('Does it fit?')).not.toBeInTheDocument();
  });

  it('asks an approver to approve a submitted contribution or return it', async () => {
    renderTable(
      [
        row('own', {
          can_approve: true,
          approvals: [
            {
              uuid: 'a',
              is_current: true,
              is_own: true,
              status: 'pending',
              question_comments: [],
            },
          ],
        }),
      ],
      { status: 'active' },
    );
    expect(
      await screen.findByTestId('approve-contribution'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Return with comments' }),
    ).toBeInTheDocument();
  });
});
