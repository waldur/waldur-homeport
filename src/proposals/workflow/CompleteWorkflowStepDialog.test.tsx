import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  proposalProposalsCompleteWorkflowStep,
  proposalProposalsStepChecklistRetrieve,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';
import { useUser } from '@/workspace/hooks';

import { CompleteWorkflowStepDialog } from './CompleteWorkflowStepDialog';

const REFUSAL =
  'Cannot complete Allocation decision: awarded amounts are missing for the following offerings: HPC Standard Allocation.';

describe('CompleteWorkflowStepDialog', () => {
  // Completing the allocation decision with an award item that grants no
  // amount is refused with a reason naming the offerings. The manager has to
  // read it to fix the award, so it stays in the dialog.
  it('shows why the backend refused the completion', async () => {
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockImplementation(
      () =>
        Promise.reject({
          detail: [REFUSAL],
          response: { status: 400 },
        }) as any,
    );

    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-1',
            step: 'allocation_decision',
            kind: 'decision',
            outcome_set: 'approval',
            is_allocation_decision: true,
            allowed_outcomes: ['approved', 'declined'],
            step_name: 'Allocation decision',
          } as any,
        }}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByText('Approved'));
    await user.click(screen.getByRole('button', { name: 'Complete step' }));

    expect(await screen.findByText(REFUSAL)).toBeInTheDocument();
    expect(
      screen.getByText('The step cannot be completed yet'),
    ).toBeInTheDocument();
  });

  // A negative outcome that ends the proposal is said up front, so the
  // manager does not read it as a step back.
  it.each([
    ['reject', /rejects the proposal/, 'Reject proposal'],
    // Not "Cancel proposal", which beside Cancel reads as a way out.
    ['cancel', /cancels the proposal/, 'Complete step'],
  ])(
    'warns that a negative outcome on a %s step ends the proposal',
    async (onNegative, text, submitLabel) => {
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{
            proposal: { uuid: 'proposal-1' } as any,
            step: {
              uuid: 'step-1',
              kind: 'assessment',
              allowed_outcomes: ['feasible', 'infeasible'],
              on_negative: onNegative,
              step_name: 'Technical assessment',
            } as any,
          }}
        />,
      );
      const alert = screen.getByTestId('negative-outcome-ends-proposal');
      expect(alert).toHaveTextContent(text);
      // Its space is kept, hidden, until a negative outcome is picked.
      expect(alert).toHaveAttribute('aria-hidden', 'true');
      expect(
        screen.getByRole('button', { name: 'Complete step' }),
      ).toBeInTheDocument();
      const user = userEvent.setup();
      await user.click(screen.getByRole('combobox'));
      await user.click(await screen.findByText('Infeasible'));
      expect(alert).toHaveAttribute('aria-hidden', 'false');
      expect(
        screen.getByRole('button', { name: submitLabel }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull();
    },
  );

  it('does not warn on a step that continues after a negative outcome', () => {
    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-1',
            kind: 'assessment',
            allowed_outcomes: ['feasible', 'infeasible'],
            on_negative: 'continue',
            step_name: 'Technical assessment',
          } as any,
        }}
      />,
    );
    expect(screen.queryByTestId('negative-outcome-ends-proposal')).toBeNull();
  });

  describe('on a check that assigns evaluation tracks', () => {
    const renderCheck = (step = {}) => {
      vi.mocked(proposalProposalsCompleteWorkflowStep)
        .mockReset()
        .mockResolvedValue({ data: {} } as any);
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{
            proposal: { uuid: 'proposal-1' } as any,
            step: {
              suggested_evaluation_track: 'standard',
              ...step,
              uuid: 'step-1',
              kind: 'decision',
              allowed_outcomes: ['eligible', 'ineligible'],
              step_name: 'Administrative check',
              evaluation_tracks: [
                { key: 'standard', name: 'Standard', is_default: true },
                { key: 'priority', name: 'EU priority', is_default: false },
                {
                  key: 'resubmission',
                  name: 'Resubmission',
                  for_resubmissions: true,
                },
              ],
            } as any,
          }}
        />,
      );
      return userEvent.setup();
    };
    const pick = async (user, box: number, option: string) => {
      await user.click(screen.getAllByRole('combobox')[box]);
      await user.click(await screen.findByText(option));
    };
    const body = () =>
      vi.mocked(proposalProposalsCompleteWorkflowStep).mock.calls[0][0].body;

    it('starts from the default track and sends the one picked', async () => {
      const user = renderCheck();
      expect(screen.getByText('Standard')).toBeInTheDocument();
      await pick(user, 0, 'Eligible');
      await pick(user, 1, 'EU priority');
      await user.click(screen.getByRole('button', { name: 'Complete step' }));
      await waitFor(() =>
        expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalled(),
      );
      expect(body().evaluation_track).toBe('priority');
    });

    it('asks for one when the proposal goes on whatever the outcome', async () => {
      const user = renderCheck({ on_negative: 'continue' });
      await pick(user, 0, 'Ineligible');
      expect(screen.getByText('Evaluation track')).toBeInTheDocument();
    });

    it('starts from the track the backend suggests', () => {
      renderCheck({ suggested_evaluation_track: 'resubmission' });
      expect(screen.getByText('Resubmission')).toBeInTheDocument();
      expect(screen.queryByText('Standard')).toBeNull();
    });

    it('asks for no track when the proposal is turned down', async () => {
      const user = renderCheck();
      await pick(user, 0, 'Ineligible');
      expect(screen.queryByText('Evaluation track')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Complete step' }));
      await waitFor(() =>
        expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalled(),
      );
      expect(body()).not.toHaveProperty('evaluation_track');
    });
  });

  describe('on a step short of what it asks for', () => {
    const MISSING = '1 of 2 required approvals given';
    const renderShort = () => {
      vi.mocked(proposalProposalsCompleteWorkflowStep)
        .mockReset()
        .mockResolvedValue({ data: {} } as any);
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{
            proposal: { uuid: 'proposal-1' } as any,
            step: {
              uuid: 'step-1',
              kind: 'assessment',
              allowed_outcomes: ['done', 'declined'],
              step_name: 'Consensus report',
              waiting_for: 'Waiting for an approval.',
              override_needed: MISSING,
            } as any,
          }}
        />,
      );
      return userEvent.setup();
    };

    it('completes it only with a reason', async () => {
      const user = renderShort();
      expect(screen.getByTestId('gate-override')).toHaveTextContent(MISSING);
      await user.click(screen.getByRole('combobox'));
      await user.click(await screen.findByText('Done'));
      await user.click(screen.getByRole('button', { name: 'Complete step' }));
      expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();
      await user.type(
        screen.getByLabelText(/Why you complete it anyway/),
        'The expert is ill.',
      );
      await user.click(screen.getByRole('button', { name: 'Complete step' }));
      await waitFor(() =>
        expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalledWith(
          expect.objectContaining({
            body: expect.objectContaining({
              outcome: 'done',
              gate_override_reason: 'The expert is ill.',
            }),
          }),
        ),
      );
    });

    it('asks for none when declining', async () => {
      const user = renderShort();
      await user.click(screen.getByRole('combobox'));
      await user.click(await screen.findByText('Declined'));
      expect(screen.queryByLabelText(/Why you complete it anyway/)).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Complete step' }));
      await waitFor(() =>
        expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalled(),
      );
    });
  });

  describe('on a step nothing has been submitted to', () => {
    const renderEmpty = (step = {}) =>
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{
            proposal: { uuid: 'proposal-1' } as any,
            step: {
              uuid: 'step-1',
              kind: 'assessment',
              allowed_outcomes: ['done', 'declined'],
              step_name: 'Consensus report',
              nothing_submitted: true,
              ...step,
            } as any,
          }}
        />,
      );

    it('says so on opening and offers only declining', async () => {
      renderEmpty();
      expect(screen.getByTestId('nothing-submitted')).toHaveTextContent(
        'it can only be declined',
      );
      await userEvent.setup().click(screen.getByRole('combobox'));
      expect(
        await screen.findByRole('option', { name: 'Done' }),
      ).toHaveAttribute('aria-disabled', 'true');
      expect(
        screen.getByRole('option', { name: 'Declined' }),
      ).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('does not offer declining where the step has no such outcome', () => {
      renderEmpty({ allowed_outcomes: ['done'] });
      expect(screen.getByTestId('nothing-submitted')).not.toHaveTextContent(
        'declined',
      );
    });

    it('gives the reason nobody can submit, without a way around it', () => {
      const reason = "Nobody holds the role 'Lead expert': assign a holder.";
      renderEmpty({ waiting_for: reason });
      expect(screen.getByText(reason)).toBeInTheDocument();
      expect(screen.queryByTestId('nothing-submitted')).toBeNull();
      expect(screen.queryByText('Complete it without that work')).toBeNull();
    });
  });

  describe('with answers filled in from an earlier step', () => {
    const prefilled = (extra: object = {}) => ({
      uuid: 'score',
      question_type: 'number',
      prefill: { answer_data: 5, step_name: 'Report' },
      existing_answer: null,
      ...extra,
    });
    const renderStep = (question: object, step: object = {}) => {
      vi.mocked(proposalProposalsStepChecklistRetrieve).mockResolvedValue({
        data: { questions: [question] },
      } as any);
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{
            proposal: { uuid: 'proposal-1' } as any,
            step: {
              uuid: 'step-1',
              call_step_uuid: 'call-step-1',
              kind: 'assessment',
              allowed_outcomes: ['done'],
              step_name: 'Decision',
              checklist_status: { has_checklist: true },
              ...step,
            } as any,
          }}
        />,
      );
    };
    const renderWith = async (question: object) => {
      renderStep(question);
      await waitFor(() =>
        expect(proposalProposalsStepChecklistRetrieve).toHaveBeenCalled(),
      );
    };

    it('warns that they are not saved', async () => {
      await renderWith(prefilled());
      expect(await screen.findByTestId('unsaved-prefill')).toHaveTextContent(
        'The form is not saved',
      );
    });

    it.each([
      ['has contributors', { contributor_source: 'role' }],
      ['is filled in per offering', { per_requested_offering: true }],
    ])('says nothing on a step that %s', async (_, step) => {
      renderStep(prefilled(), step);
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(screen.queryByTestId('unsaved-prefill')).toBeNull();
    });

    it.each([
      [
        'saved',
        prefilled({ prefill: null, existing_answer: { answer_data: 5 } }),
      ],
      [
        'hidden',
        prefilled({
          dependencies_info: {
            logic: 'and',
            conditions: [{ question_uuid: 'other', is_met: false }],
          },
        }),
      ],
    ])('says nothing of an answer that is %s', async (_, question) => {
      await renderWith(question);
      // Let the form's answers arrive before looking.
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(screen.queryByTestId('unsaved-prefill')).toBeNull();
    });
  });

  it('says the step waits for the lead of its role', () => {
    const message =
      "Only the lead of the role 'Rapporteur' contributes to this step; mark one holder as the lead.";
    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-2',
            kind: 'assessment',
            outcome_set: 'done',
            allowed_outcomes: ['done'],
            step_name: 'Consolidated report',
            contributors_lead_only: true,
            awaiting_lead: message,
          } as any,
        }}
      />,
    );

    expect(
      screen.getByText('The step is waiting for a lead'),
    ).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it('says why a step cannot move on', () => {
    const message =
      'Nobody is on the team of Cloud VM Package to assess it: a call manager can submit the assessment in its place.';
    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-3',
            kind: 'assessment',
            outcome_set: 'feasibility',
            allowed_outcomes: ['feasible', 'infeasible'],
            step_name: 'Technical assessment',
            waiting_for: message,
          } as any,
        }}
      />,
    );

    expect(screen.getByText('The step cannot move on yet')).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it('asks to confirm completing a step without the work it waits for', async () => {
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockReset();
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockResolvedValue({
      data: {},
    } as any);
    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-5',
            kind: 'assessment',
            outcome_set: 'done',
            allowed_outcomes: ['done'],
            step_name: 'Consensus report',
            waiting_for:
              "Nobody holds the role 'Consensus expert' on this proposal to contribute: assign a holder.",
          } as any,
        }}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByText('Done'));
    await user.click(screen.getByRole('button', { name: 'Complete step' }));
    expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();

    await user.click(screen.getByText('Complete it without that work'));
    await user.click(screen.getByRole('button', { name: 'Complete step' }));
    await vi.waitFor(() =>
      expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalled(),
    );
  });

  it('offers no completing without the work of the requested offerings', () => {
    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-6',
            kind: 'assessment',
            outcome_set: 'feasibility',
            allowed_outcomes: ['feasible', 'infeasible'],
            step_name: 'Technical assessment',
            per_requested_offering: true,
            waiting_for:
              'Several assessments of HPC are submitted: pick the one that stands.',
          } as any,
        }}
      />,
    );
    expect(screen.getByText(/pick the one that stands/)).toBeInTheDocument();
    expect(
      screen.queryByText('Complete it without that work'),
    ).not.toBeInTheDocument();
  });

  it('asks to confirm completing an assignment that leaves the reviews short', async () => {
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockReset();
    vi.mocked(proposalProposalsCompleteWorkflowStep).mockResolvedValue({
      data: {},
    } as any);
    const warning =
      'Scientific review needs 3 reviews; 0 reviewers are assigned.';
    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-4',
            kind: 'assignment',
            outcome_set: 'done',
            allowed_outcomes: ['done'],
            step_name: 'Scientific reviewer assignment',
            completion_warning: warning,
          } as any,
        }}
      />,
    );
    expect(screen.getByTestId('completion-warning')).toHaveTextContent(warning);

    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByText('Done'));
    await user.click(screen.getByRole('button', { name: 'Complete step' }));
    expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();

    await user.click(screen.getByText('Complete the step anyway'));
    await user.click(screen.getByRole('button', { name: 'Complete step' }));
    await vi.waitFor(() =>
      expect(proposalProposalsCompleteWorkflowStep).toHaveBeenCalled(),
    );
  });

  it('shows the score against the threshold and allows only declining below it', async () => {
    renderWithProviders(
      <CompleteWorkflowStepDialog
        resolve={{
          proposal: { uuid: 'proposal-1' } as any,
          step: {
            uuid: 'step-1',
            step: 'allocation_decision',
            kind: 'decision',
            outcome_set: 'approval',
            is_allocation_decision: true,
            allowed_outcomes: ['approved', 'declined'],
            step_name: 'Allocation decision',
            score_gate: {
              score: 2.8,
              threshold: 3,
              source_step_name: 'Consensus report',
              passes: false,
            },
          } as any,
        }}
      />,
    );

    expect(
      screen.getByText('Score 2.8 / threshold 3 (Consensus report)'),
    ).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox'));
    expect(
      await screen.findByRole('option', { name: 'Approved' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('option', { name: 'Declined' }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  describe("an applicant's step", () => {
    const awardResponse = {
      uuid: 'step-2',
      step: 'award_response',
      kind: 'applicant_action',
      completer: 'applicant',
      outcome_set: 'acceptance',
      allowed_outcomes: ['accepted', 'declined'],
      step_name: 'Award response',
    } as any;
    const proposal = {
      uuid: 'proposal-1',
      created_by_uuid: 'applicant',
    } as any;

    it('asks someone outside the team why they answer for the applicant', async () => {
      vi.mocked(useUser).mockReturnValue({
        uuid: 'staff',
        is_staff: true,
        permissions: [],
      } as any);
      vi.mocked(proposalProposalsCompleteWorkflowStep).mockClear();
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{ proposal, step: awardResponse }}
        />,
      );

      expect(screen.getByTestId('answer-for-applicant')).toBeInTheDocument();
      const user = userEvent.setup();
      await user.click(screen.getByRole('combobox'));
      await user.click(await screen.findByText('Accepted'));
      await user.click(screen.getByRole('button', { name: 'Complete step' }));
      expect(
        await screen.findByText('Say why you answer for the applicant.'),
      ).toBeInTheDocument();
      expect(proposalProposalsCompleteWorkflowStep).not.toHaveBeenCalled();
    });

    it('leaves the comment optional for the applicant', () => {
      vi.mocked(useUser).mockReturnValue({
        uuid: 'applicant',
        permissions: [],
      } as any);
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{ proposal, step: awardResponse }}
        />,
      );
      expect(
        screen.queryByTestId('answer-for-applicant'),
      ).not.toBeInTheDocument();
      expect(screen.getByText('Comment')).toBeInTheDocument();
    });

    it('asks no reason of the call team on a step the call gives it', () => {
      vi.mocked(useUser).mockReturnValue({
        uuid: 'manager',
        permissions: [],
      } as any);
      renderWithProviders(
        <CompleteWorkflowStepDialog
          resolve={{
            proposal,
            step: { ...awardResponse, completer: 'call_manager' },
          }}
        />,
      );
      expect(
        screen.queryByTestId('answer-for-applicant'),
      ).not.toBeInTheDocument();
    });
  });
});
