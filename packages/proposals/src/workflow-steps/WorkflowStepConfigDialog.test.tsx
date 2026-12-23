import { renderWithProviders } from '@/test/harness';
import { openAndSelectOption } from '@/test/select';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  proposalProtectedCallsProposalRolesList,
  proposalProtectedCallsStepChecklistsList,
  proposalProtectedCallsWorkflowStepKindsList,
  proposalProtectedCallsWorkflowStepsList,
  proposalProtectedCallsWorkflowStepsPartialUpdate,
  proposalProtectedCallsWorkflowStepsStartForm,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';
import { useModal } from 'waldur-ui';

import { STEP_KINDS } from '../workflow/stepKinds.fixture';

import { WorkflowStepConfigDialog } from './WorkflowStepConfigDialog';

const call = { uuid: 'call-uuid' } as any;

const assessment = {
  uuid: 'report-uuid',
  key: 'individual-report',
  kind: 'assessment',
  name: 'Individual report',
  description: '',
  outcome_set: 'reviewed',
  completer: 'reviewer',
  on_negative: 'reject',
  is_enabled: true,
  is_mandatory: false,
  is_allocation_decision: false,
  transition_mode: 'automatic_on_completion',
  criteria: [{ name: 'Impact', order: 0 }],
} as any;

const allocationDecision = {
  uuid: 'decision-uuid',
  key: 'allocation_decision',
  kind: 'decision',
  name: 'Allocation decision',
  outcome_set: 'approval',
  completer: 'call_manager',
  on_negative: 'reject',
  is_enabled: true,
  is_mandatory: true,
  is_allocation_decision: true,
  allocation_time: 'fixed_date',
  transition_mode: 'automatic_on_completion',
} as any;

const panelDecision = {
  ...allocationDecision,
  uuid: 'panel-uuid',
  key: 'panel_review',
  name: 'Panel review',
  completer: 'panel_member',
  is_mandatory: false,
  is_allocation_decision: false,
  allocation_time: 'on_decision',
};

const awardResponse = {
  uuid: 'award-uuid',
  key: 'award_response',
  kind: 'applicant_action',
  name: 'Award response',
  outcome_set: 'acceptance',
  completer: 'applicant',
  on_negative: 'cancel',
  is_enabled: true,
  is_mandatory: false,
  is_allocation_decision: false,
  transition_mode: 'automatic_on_completion',
} as any;

const responseToReviews = {
  ...awardResponse,
  uuid: 'response-uuid',
  key: 'response_to_reviews',
  name: 'Response to reviews',
  outcome_set: 'submitted',
  order: 5,
  input_steps: ['report-uuid'],
} as any;

const renderDialog = (step, refetch = vi.fn(), forCall = call) =>
  renderWithProviders(
    <WorkflowStepConfigDialog resolve={{ call: forCall, step, refetch }} />,
  );

const save = (user) =>
  user.click(screen.getByRole('button', { name: /Save/i }));

// Opens a page of the dialog from the indicator along its top.
const goToPage = (user, name: string) =>
  user.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));

describe('WorkflowStepConfigDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(proposalProtectedCallsWorkflowStepKindsList).mockResolvedValue({
      data: STEP_KINDS,
    } as any);
    vi.mocked(proposalProtectedCallsStepChecklistsList).mockResolvedValue({
      data: [],
    } as any);
    vi.mocked(
      proposalProtectedCallsWorkflowStepsPartialUpdate,
    ).mockResolvedValue({} as any);
  });

  it('renames the step', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    renderDialog(assessment, refetch);

    const name = await screen.findByLabelText(/^Name/);
    await user.clear(name);
    await user.type(name, 'Reviewer report');
    await save(user);

    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid', obj_uuid: 'report-uuid' },
        body: expect.objectContaining({ name: 'Reviewer report' }),
      }),
    );
    const { body } = vi.mocked(proposalProtectedCallsWorkflowStepsPartialUpdate)
      .mock.calls[0][0];
    // The kind is fixed once the step exists, and the switch was untouched.
    expect(body).not.toHaveProperty('kind');
    expect(body).not.toHaveProperty('is_enabled');
    expect(refetch).toHaveBeenCalled();
  });

  it("shows an assessment's review settings and criteria only", async () => {
    const user = userEvent.setup();
    renderDialog(assessment);

    expect(
      await screen.findByText('Configure step: Individual report'),
    ).toBeInTheDocument();
    await screen.findByLabelText(/^Name/);
    await goToPage(user, 'Participants');
    expect(await screen.findByLabelText(/Minimum contributions/)).toBeVisible();
    expect(screen.getByLabelText(/Maximum contributions/)).toBeVisible();
    expect(
      screen.getByLabelText(/One contribution per requested offering/),
    ).toBeVisible();
    await goToPage(user, 'Outcome and review');
    expect(screen.getByText('Criteria')).toBeVisible();
    expect(screen.getByLabelText(/Blind review/)).toBeVisible();
    expect(screen.queryByLabelText(/Allocation decision/)).toBeNull();
    expect(screen.queryByText('Allocation timing')).toBeNull();
  });

  it('offers allocation timing on the allocation decision, with no switch to turn it off', async () => {
    const user = userEvent.setup();
    renderDialog(allocationDecision);

    await screen.findByLabelText(/^Name/);
    await goToPage(user, 'Timing');
    expect(await screen.findByText('Allocation timing')).toBeVisible();
    expect(screen.queryByText('Criteria')).toBeNull();
    expect(screen.queryByLabelText(/Step enabled/)).toBeNull();
  });

  it('offers no allocation timing on any other decision', async () => {
    renderDialog(panelDecision);

    expect(
      await screen.findByLabelText(/Allocation decision/),
    ).toBeInTheDocument();
    expect(screen.queryByText('Allocation timing')).toBeNull();
    expect(screen.getByLabelText(/Step enabled/)).toBeInTheDocument();
  });

  // The award toggle is gone: the award response is an applicant step like
  // any other, switched and configured on its own row.
  it('configures the award response as an ordinary applicant step', async () => {
    const user = userEvent.setup();
    renderDialog(awardResponse);

    const enabled = await screen.findByLabelText(/Step enabled/);
    expect(screen.queryByText(/Include award response/i)).toBeNull();
    expect(screen.queryByText('Criteria')).toBeNull();

    await user.click(enabled);
    await save(user);

    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).toHaveBeenCalledWith({
        path: { uuid: 'call-uuid', obj_uuid: 'award-uuid' },
        body: expect.objectContaining({
          is_enabled: false,
          outcome_set: 'acceptance',
          on_negative: 'cancel',
        }),
      }),
    );
  });

  // An applicant step reads its inputs whatever the call says about
  // showing reviews, so the editor says so when it takes hidden reviews.
  describe('on an applicant step taking reviews as input', () => {
    const hiddenReviewsWarning =
      'Applicants will see these reviews while they respond, even though this call hides reviews.';

    beforeEach(() => {
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: [{ ...assessment, order: 3 }, responseToReviews],
      } as any);
    });

    it('warns when the call hides reviews from applicants', async () => {
      renderDialog(responseToReviews, vi.fn(), {
        uuid: 'call-uuid',
        reviews_visible_to_submitters: false,
      });

      const user = userEvent.setup();
      await screen.findByLabelText(/^Name/);
      await goToPage(user, 'Inputs and visibility');
      expect(await screen.findByText(hiddenReviewsWarning)).toBeVisible();
    });

    it('says the opposite of reviews shown with the results', async () => {
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: [
          {
            ...assessment,
            order: 3,
            applicant_visibility_timing: 'at_results_publication',
          },
          responseToReviews,
        ],
      } as any);
      renderDialog(responseToReviews, vi.fn(), {
        uuid: 'call-uuid',
        reviews_visible_to_submitters: false,
      });

      const user = userEvent.setup();
      await screen.findByLabelText(/^Name/);
      await goToPage(user, 'Inputs and visibility');
      expect(
        await screen.findByText(
          /^Applicants will not see what these steps produced while they respond/,
        ),
      ).toHaveTextContent(assessment.name);
      expect(screen.queryByText(hiddenReviewsWarning)).toBeNull();
    });

    it('says nothing when the call shows reviews to applicants', async () => {
      renderDialog(responseToReviews, vi.fn(), {
        uuid: 'call-uuid',
        reviews_visible_to_submitters: true,
      });

      await screen.findByLabelText(/Input steps/);
      await waitFor(() =>
        expect(proposalProtectedCallsWorkflowStepsList).toHaveBeenCalled(),
      );
      expect(screen.queryByText(hiddenReviewsWarning)).toBeNull();
    });
  });

  // The backend refuses to move the allocation decision on an active call.
  it('keeps the allocation decision flag fixed on an active call', async () => {
    renderDialog(panelDecision, vi.fn(), {
      uuid: 'call-uuid',
      state: 'active',
    });

    const flag = await screen.findByLabelText(/Allocation decision/);
    expect(flag).toBeDisabled();
    expect(
      screen.getByText(
        'The call is active, so its allocation decision stays on the step it is on.',
      ),
    ).toBeInTheDocument();
  });

  it('refuses a second allocation decision with the reason inside the dialog', async () => {
    const user = userEvent.setup();
    vi.mocked(
      proposalProtectedCallsWorkflowStepsPartialUpdate,
    ).mockRejectedValue({
      is_allocation_decision: [
        'The call already has an allocation decision step.',
      ],
      status: 400,
      response: { status: 400 },
    });
    renderDialog(panelDecision);

    await user.click(await screen.findByLabelText(/Allocation decision/));
    await save(user);

    // In the banner at the top, and under the flag itself.
    expect(
      await screen.findAllByText(
        'The call already has an allocation decision step.',
      ),
    ).toHaveLength(2);
  });

  it("offers the forms of the call's organisation only", async () => {
    renderDialog(assessment, vi.fn(), {
      uuid: 'call-uuid',
      customer_uuid: 'customer-uuid',
    });

    expect(await screen.findByText('Checklist')).toBeInTheDocument();
    await waitFor(() =>
      expect(proposalProtectedCallsStepChecklistsList).toHaveBeenCalledWith({
        query: { customer_uuid: 'customer-uuid', call_uuid: 'call-uuid' },
      }),
    );
  });

  describe('a shared form', () => {
    const FORMS = [
      { uuid: 'shared-uuid', name: 'Shared review', owned_by_call: false },
      { uuid: 'own-uuid', name: 'Own review', owned_by_call: true },
    ];

    beforeEach(() => {
      vi.mocked(proposalProtectedCallsStepChecklistsList).mockResolvedValue({
        data: FORMS,
      } as any);
      vi.mocked(proposalProtectedCallsWorkflowStepsStartForm).mockResolvedValue(
        {} as any,
      );
    });

    const pickForm = async (user, step, name: string) => {
      renderDialog(step);
      await screen.findByLabelText(/^Name/);
      await goToPage(user, 'Outcome and review');
      await openAndSelectOption(user, /^Checklist$/, name);
    };

    const patchedBody = () =>
      vi.mocked(proposalProtectedCallsWorkflowStepsPartialUpdate).mock
        .calls[0][0].body;

    it('gives the step a copy by default, after saving its settings', async () => {
      const user = userEvent.setup();
      await pickForm(user, assessment, 'Shared review');

      expect(
        screen.getByRole('radio', { name: /Make a copy for this call/ }),
      ).toBeChecked();
      await save(user);

      await waitFor(() =>
        expect(
          proposalProtectedCallsWorkflowStepsStartForm,
        ).toHaveBeenCalledWith({
          path: { uuid: 'call-uuid', obj_uuid: 'report-uuid' },
          body: {
            source: 'template',
            checklist: 'shared-uuid',
            name: 'Shared review',
            replace: false,
            replacing: null,
          },
        }),
      );
      // The step keeps no shared form of its own meanwhile.
      expect(patchedBody()).not.toHaveProperty('checklist');
    });

    it('attaches the original when the user chooses it', async () => {
      const user = userEvent.setup();
      await pickForm(user, assessment, 'Shared review');

      await user.click(screen.getByRole('radio', { name: /Use the original/ }));
      await save(user);

      await waitFor(() =>
        expect(patchedBody()).toMatchObject({ checklist: 'shared-uuid' }),
      );
      expect(
        proposalProtectedCallsWorkflowStepsStartForm,
      ).not.toHaveBeenCalled();
    });

    it("attaches the call's own form without asking", async () => {
      const user = userEvent.setup();
      await pickForm(user, assessment, 'Own review');

      expect(screen.queryByText('Make a copy for this call')).toBeNull();
      await save(user);

      await waitFor(() =>
        expect(patchedBody()).toMatchObject({ checklist: 'own-uuid' }),
      );
      expect(
        proposalProtectedCallsWorkflowStepsStartForm,
      ).not.toHaveBeenCalled();
    });

    it("asks before a copy replaces the step's own form", async () => {
      const user = userEvent.setup();
      const { confirm } = useModal();
      vi.mocked(confirm).mockRejectedValueOnce(undefined);
      vi.mocked(proposalProtectedCallsWorkflowStepsList).mockResolvedValue({
        data: [],
      } as any);
      const withOwnForm = {
        ...assessment,
        checklist: 'own-uuid',
        checklist_name: 'Own review',
        checklist_shared: false,
      };
      await pickForm(user, withOwnForm, 'Shared review');
      await save(user);

      await waitFor(() =>
        expect(confirm).toHaveBeenCalledWith(
          'Replace Own review?',
          'Own review belongs to this step only. It is deleted with its questions, unless someone has already filled it in.',
          expect.anything(),
        ),
      );
      // Declined: nothing is saved.
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).not.toHaveBeenCalled();

      await save(user);
      await waitFor(() =>
        expect(
          proposalProtectedCallsWorkflowStepsStartForm,
        ).toHaveBeenCalledWith(
          expect.objectContaining({
            body: expect.objectContaining({
              replace: true,
              replacing: 'own-uuid',
            }),
          }),
        ),
      );
    });

    it('says so when the settings were saved but the copy was refused', async () => {
      const user = userEvent.setup();
      const refusal = { status: 400 };
      vi.mocked(proposalProtectedCallsWorkflowStepsStartForm).mockRejectedValue(
        refusal,
      );
      await pickForm(user, assessment, 'Shared review');
      await save(user);

      const { showErrorResponse } = useNotify();
      await waitFor(() =>
        expect(showErrorResponse).toHaveBeenCalledWith(
          refusal,
          'The settings were saved, but the step kept its form.',
        ),
      );
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).toHaveBeenCalled();
    });
  });

  it('shows a refused form under the checklist field', async () => {
    const user = userEvent.setup();
    vi.mocked(
      proposalProtectedCallsWorkflowStepsPartialUpdate,
    ).mockRejectedValue({
      checklist: ['This form belongs to another organisation.'],
      status: 400,
      response: { status: 400 },
    });
    renderDialog(assessment);

    const name = await screen.findByLabelText(/^Name/);
    await user.type(name, ' 2');
    await save(user);

    // In the banner at the top, and under the checklist field, whose page
    // the dialog opens and flags.
    expect(
      await screen.findAllByText('This form belongs to another organisation.'),
    ).toHaveLength(2);
    await waitFor(() =>
      expect(screen.getByLabelText(/^Checklist$/)).toBeVisible(),
    );
    expect(name).not.toBeVisible();
    expect(
      screen.getByRole('button', { name: /^Outcome and review.*has errors/ }),
    ).toBeInTheDocument();
  });

  it('saves from any page', async () => {
    const user = userEvent.setup();
    renderDialog(assessment);

    await screen.findByLabelText(/^Name/);
    await goToPage(user, 'Timing');
    await user.type(screen.getByLabelText(/Estimated duration/), '14');
    await save(user);

    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).toHaveBeenCalled(),
    );
    const { body } = vi.mocked(proposalProtectedCallsWorkflowStepsPartialUpdate)
      .mock.calls[0][0];
    expect(Number(body.duration_in_days)).toBe(14);
  });
  it('ends on a Check page reading back the unsaved values', async () => {
    const user = userEvent.setup();
    renderDialog(assessment);

    const name = await screen.findByLabelText(/^Name/);
    await user.clear(name);
    await user.type(name, 'Reviewer report');
    await goToPage(user, 'Timing');
    await user.type(screen.getByLabelText(/Estimated duration/), '21');
    await goToPage(user, 'Check');

    const summary = await screen.findByTestId('step-check-summary');
    expect(summary).toHaveTextContent('Reviewer report');
    expect(summary).toHaveTextContent('due 21 days after it starts');
    expect(screen.getByTestId('step-check-basics')).toHaveTextContent(
      'Reviewer report',
    );
    // Empty optional values say so.
    expect(screen.getByTestId('step-check-basics')).toHaveTextContent(
      'Not set',
    );
  });

  it('goes back to the Check page from a page opened from it', async () => {
    const user = userEvent.setup();
    renderDialog(assessment);

    await screen.findByLabelText(/^Name/);
    await goToPage(user, 'Check');
    const basics = await screen.findByTestId('step-check-basics');
    await user.click(
      within(basics).getByRole('button', { name: 'Edit Basics' }),
    );
    expect(screen.getByLabelText(/^Name/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Back to check' }));
    expect(await screen.findByTestId('step-check-page')).toBeInTheDocument();
  });

  it('saves from the Check page', async () => {
    const user = userEvent.setup();
    renderDialog(assessment);

    const name = await screen.findByLabelText(/^Name/);
    await user.type(name, ' 2');
    await goToPage(user, 'Check');
    await screen.findByTestId('step-check-page');
    await save(user);

    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).toHaveBeenCalled(),
    );
  });

  it('puts the cursor in a multiple select it is asked to show', async () => {
    vi.mocked(proposalProtectedCallsProposalRolesList).mockResolvedValue({
      data: [{ uuid: 'rapporteur', name: 'Rapporteur' }],
    } as any);
    renderWithProviders(
      <WorkflowStepConfigDialog
        resolve={{
          call,
          step: {
            ...assessment,
            uuid: 'assign-uuid',
            kind: 'assignment',
            name: 'Rapporteur assignment',
            outcome_set: 'done',
            completer: 'call_manager',
            assigns_roles: ['rapporteur'],
          },
          initialPage: 'participants',
          initialField: 'assigns_roles',
        }}
      />,
    );
    const field = await screen.findByRole('combobox', {
      name: /Assigns roles/,
    });
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('names the role whose holders contribute, and offers the others', async () => {
    vi.mocked(proposalProtectedCallsProposalRolesList).mockResolvedValue({
      data: [
        { uuid: 'rapporteur', name: 'Rapporteur' },
        { uuid: 'chair', name: 'Panel chair' },
      ],
    } as any);
    const user = userEvent.setup();
    renderWithProviders(
      <WorkflowStepConfigDialog
        resolve={{
          call,
          step: {
            ...assessment,
            contributor_source: 'proposal_role:12',
            contributor_proposal_role_uuid: 'rapporteur',
            min_contributions: 1,
          },
          initialPage: 'participants',
        }}
      />,
    );
    expect(await screen.findByText('Holders of Rapporteur')).toBeVisible();
    await openAndSelectOption(user, /^Contributors/, 'Holders of Panel chair');
    await save(user);
    await waitFor(() =>
      expect(
        proposalProtectedCallsWorkflowStepsPartialUpdate,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            contributor_source: 'proposal_role:chair',
          }),
        }),
      ),
    );
  });

  it('opens on the page it is asked for', async () => {
    renderWithProviders(
      <WorkflowStepConfigDialog
        resolve={{ call, step: assessment, initialPage: 'timing' }}
      />,
    );
    expect(await screen.findByLabelText(/Estimated duration/)).toBeVisible();
  });
});
