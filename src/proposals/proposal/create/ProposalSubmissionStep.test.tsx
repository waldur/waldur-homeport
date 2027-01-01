import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Field, useFormState } from 'react-final-form';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  proposalProposalsAttachDocument,
  proposalProposalsChecklistRetrieve,
  proposalProposalsSubmit,
  proposalProposalsSubmitAnswers,
  proposalProposalsUpdateProjectDetails,
} from 'waldur-js-client';

import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ProposalSubmissionStep } from './ProposalSubmissionStep';

// Lists the fields the form counts as unsaved.
const DirtyFields = () => {
  const { dirtyFields } = useFormState({ subscription: { dirtyFields: true } });
  return (
    <span data-testid="dirty">
      {Object.keys(dirtyFields)
        .filter((field) => dirtyFields[field])
        .join(',')}
    </span>
  );
};

// Every request of the proposal, as the shared query returns them.
const resourceRows = vi.hoisted(() => ({ current: undefined as any }));
vi.mock('waldur-proposals/src/useProposalResourceRows', () => ({
  useProposalResourceRows: () => ({ data: resourceRows.current }),
}));

// Sections open and close in the URL, which jsdom will not rewrite here:
// every section reads as open and a toggle is only recorded. A test of
// opening a section itself asks for the real hook (realAccordion).
const togglePanel = vi.hoisted(() => vi.fn());
const accordion = vi.hoisted(() => ({ real: false }));
vi.mock(
  'waldur-proposals/src/draft/useAccordionUrlState',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('waldur-proposals/src/draft/useAccordionUrlState')
      >();
    return {
      useAccordionUrlState: (
        ...args: Parameters<typeof actual.useAccordionUrlState>
      ) =>
        accordion.real
          ? actual.useAccordionUrlState(...args)
          : { isPanelOpen: () => true, togglePanel },
    };
  },
);

// What the Project details step requires; a test sets it before rendering.
const projectStep = vi.hoisted(() => ({
  required: false,
  requiredFields: [] as string[],
}));

// One stand-in step: fills resources_init through change(), the way the
// resource table does, and has one real input for typed text. A second one
// reports whether the resource requests count as complete.
vi.mock('./steps', () => ({
  createProposalSteps: () => [
    {
      id: 'step-resource-requests',
      label: 'Resource requests',
      component: ({ params }) => (
        <>
          <span data-testid="requests-complete">
            {String(params.isCompleted)}
          </span>
          <span data-testid="requests-open">{String(params.isOpen)}</span>
        </>
      ),
    },
    {
      id: 'step-project',
      label: 'Project details',
      required: projectStep.required,
      requiredFields: projectStep.requiredFields,
      component: ({ params }) => (
        <>
          <span data-testid="project-complete">
            {String(params.isCompleted)}
          </span>
          <button
            type="button"
            onClick={() => params.change('resources_init', [{ uuid: 'r1' }])}
          >
            Fill
          </button>
          <span data-testid="resources">
            {params.values?.resources_init?.length ?? 0}
          </span>
          <Field name="description" component="input" aria-label="Desc" />
          <Field
            name="contact_emails"
            render={({ input, meta }) => (
              <>
                <input
                  {...input}
                  value={input.value ?? ''}
                  aria-label="Contact emails"
                />
                <span data-testid="contact-emails-error">
                  {meta.touched &&
                    !meta.dirtySinceLastSubmit &&
                    (meta.submitError || '')}
                </span>
              </>
            )}
          />
          <Field name="supporting_documentation" render={() => null} />
          <button
            type="button"
            onClick={() =>
              params.change('supporting_documentation', [{ name: 'cv.pdf' }])
            }
          >
            Attach
          </button>
          <DirtyFields />
          <span data-testid="refused-documents">
            {params.refusedDocuments
              ?.map(({ name, reason }) => `${name}: ${reason}`)
              .join(' ')}
          </span>
        </>
      ),
    },
    {
      id: 'step-compliance',
      label: 'Compliance checklist',
      // A checklist answer with a range, and why it is refused: its own
      // check or the backend's.
      component: () => (
        <Field
          name="compliance_q1"
          validate={(value) =>
            value && Number(value) > 10 ? 'At most 10' : undefined
          }
          parse={(value) => (value === '' ? null : Number(value))}
          render={({ input, meta }) => (
            <>
              <input {...input} value={input.value ?? ''} aria-label="Answer" />
              <span data-testid="answer-error">
                {meta.error ||
                  (!meta.dirtySinceLastSubmit && meta.submitError) ||
                  ''}
              </span>
            </>
          )}
        />
      ),
    },
  ],
}));

vi.mock('./ProposalSidebar', () => ({
  ProposalSidebar: ({
    saveAsDraft,
    hasUnsavedChanges,
    hasRefusedValues,
    onSelectStep,
    refusedSubmit,
  }) => (
    <>
      <button type="submit">Submit</button>
      <span data-testid="refused-submit">{refusedSubmit?.join(' ')}</span>
      <button type="button" onClick={saveAsDraft}>
        Save as draft
      </button>
      <button
        type="button"
        onClick={() => onSelectStep?.('step-resource-requests')}
      >
        Progress: Resource requests
      </button>
      <span data-testid="unsaved">{String(hasUnsavedChanges)}</span>
      <span data-testid="refused">{String(hasRefusedValues)}</span>
    </>
  ),
}));

const proposal = {
  uuid: 'p1',
  call_uuid: 'c1',
  state: 'draft',
  name: 'Proposal',
  description: 'Saved description',
  project_summary: 'Summary',
  science_fields: [],
  can_submit: { can_submit: true, error: null },
};

const renderStep = ({
  call,
  changes = {},
}: { call?: any; changes?: Record<string, unknown> } = {}) => {
  const ui = (p) => (
    <ProposalSubmissionStep
      proposal={p}
      call={call}
      refetch={vi.fn()}
      reviews={[]}
    />
  );
  const { rerender } = renderWithProviders(ui({ ...proposal, ...changes }));
  // What Save as draft and a revisit both do: the proposal comes back as a
  // new object, which rebuilds the form's initialValues.
  const refetchProposal = (changes = {}) =>
    rerender(ui({ ...proposal, ...changes }));
  return { refetchProposal };
};

const slurm = {
  offering_type: 'Marketplace.SiteAgent',
  components: [{ type: 'cpu_hours', name: 'CPU hours', billing_type: 'limit' }],
  options: {
    order: ['qos'],
    options: { qos: { type: 'select_string', label: 'QoS', required: true } },
  },
};
const requestRow = (uuid: string, attributes: Record<string, unknown>) => ({
  uuid,
  requested_offering: slurm,
  limits: { cpu_hours: 1000 },
  attributes,
});

describe('ProposalSubmissionStep', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resourceRows.current = undefined;
    projectStep.required = false;
    projectStep.requiredFields = [];
  });

  it('opens a collapsed section picked in Progress, and keeps it open', async () => {
    // The open sections are mirrored into the URL, which the test page's
    // history does not take.
    const replaceState = vi
      .spyOn(window.history, 'replaceState')
      .mockImplementation(() => {});
    onTestFinished(() => replaceState.mockRestore());
    accordion.real = true;
    onTestFinished(() => {
      accordion.real = false;
    });
    renderStep();
    expect(screen.getByTestId('requests-open')).toHaveTextContent('false');
    const pick = screen.getByRole('button', {
      name: 'Progress: Resource requests',
    });
    await userEvent.click(pick);
    expect(screen.getByTestId('requests-open')).toHaveTextContent('true');
    await userEvent.click(pick);
    expect(screen.getByTestId('requests-open')).toHaveTextContent('true');
  });

  it('drops a file the proposal refuses and says why, as the server wrote it', async () => {
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    const refusal = {
      status: 400,
      statusText: 'Bad Request',
      file: ['This call accepts supporting documents only as PDF.'],
    };
    vi.mocked(proposalProposalsAttachDocument).mockRejectedValue(refusal);
    const { showError, showErrorResponse, showSuccess } = useNotify();
    renderStep();
    await userEvent.click(screen.getByText('Attach'));

    await userEvent.click(screen.getByText('Save as draft'));
    await waitFor(() =>
      expect(proposalProposalsAttachDocument).toHaveBeenCalledTimes(1),
    );

    // The server's message, without its status and field name, and no
    // success notice beside it: the same notice says the rest was saved.
    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith(
        'cv.pdf was not attached. This call accepts supporting documents only as PDF. The rest of your changes were saved.',
      ),
    );
    expect(showErrorResponse).not.toHaveBeenCalled();
    expect(showSuccess).not.toHaveBeenCalled();
    // The refused file is no longer staged, so nothing is left unsaved; it
    // is named under the uploader instead.
    await waitFor(() =>
      expect(screen.getByTestId('dirty')).not.toHaveTextContent(
        'supporting_documentation',
      ),
    );
    expect(screen.getByTestId('refused-documents')).toHaveTextContent(
      'cv.pdf: This call accepts supporting documents only as PDF.',
    );
  });

  // Over the page limit: checked when the proposal is submitted, after the
  // documents picked since the last save were attached.
  it('does not attach a file again after the submit itself is refused', async () => {
    const reason = '“plan.pdf” has 12 pages, limit 10.';
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    vi.mocked(proposalProposalsAttachDocument).mockResolvedValue({} as any);
    vi.mocked(proposalProposalsSubmit).mockRejectedValue({
      status: 400,
      statusText: 'Bad Request',
      data: [reason],
    });
    const { showError, showErrorResponse } = useNotify();
    renderStep();
    await userEvent.click(screen.getByText('Attach'));

    await userEvent.click(screen.getByText('Submit'));
    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith(`Not submitted: ${reason}`),
    );
    expect(showErrorResponse).not.toHaveBeenCalled();
    expect(screen.getByTestId('refused-submit')).toHaveTextContent(reason);
    expect(screen.getByTestId('dirty')).not.toHaveTextContent(
      'supporting_documentation',
    );

    vi.mocked(proposalProposalsSubmit).mockResolvedValue({} as any);
    await userEvent.click(screen.getByText('Submit'));
    await waitFor(() =>
      expect(proposalProposalsSubmit).toHaveBeenCalledTimes(2),
    );
    expect(proposalProposalsAttachDocument).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('refused-submit')).toBeEmptyDOMElement();
  });

  it('fails the save when an upload breaks for another reason', async () => {
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    const outage = { status: 500, detail: 'Internal error' };
    vi.mocked(proposalProposalsAttachDocument).mockRejectedValue(outage);
    const { showErrorResponse, showSuccess } = useNotify();
    renderStep();
    await userEvent.click(screen.getByText('Attach'));

    await userEvent.click(screen.getByText('Save as draft'));

    await waitFor(() =>
      expect(showErrorResponse).toHaveBeenCalledWith(
        outage,
        'Something went wrong',
      ),
    );
    expect(showSuccess).not.toHaveBeenCalled();
  });

  describe('a call that requires documents', () => {
    beforeEach(() => {
      projectStep.required = true;
      projectStep.requiredFields = ['supporting_documentation'];
    });

    it('completes the step with a document already on the proposal', () => {
      renderWithProviders(
        <ProposalSubmissionStep
          proposal={{
            ...proposal,
            supporting_documentation: [{ uuid: 'd1', file_name: 'cv.pdf' }],
          }}
          refetch={vi.fn()}
          reviews={[]}
        />,
      );
      expect(screen.getByTestId('project-complete')).toHaveTextContent('true');
    });

    it('leaves the step open until a file is picked or stored', async () => {
      renderWithProviders(
        <ProposalSubmissionStep
          proposal={{ ...proposal, supporting_documentation: [] }}
          refetch={vi.fn()}
          reviews={[]}
        />,
      );
      expect(screen.getByTestId('project-complete')).toHaveTextContent('false');
      await userEvent.click(screen.getByText('Attach'));
      expect(screen.getByTestId('project-complete')).toHaveTextContent('true');
    });

    it('stays complete after Save as draft moves the file to the proposal', async () => {
      vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
        {} as any,
      );
      vi.mocked(proposalProposalsAttachDocument).mockResolvedValue({} as any);
      const { refetchProposal } = renderStep();
      await userEvent.click(screen.getByText('Attach'));
      expect(screen.getByTestId('project-complete')).toHaveTextContent('true');

      await userEvent.click(screen.getByText('Save as draft'));
      await waitFor(() =>
        expect(proposalProposalsAttachDocument).toHaveBeenCalledTimes(1),
      );
      refetchProposal({
        supporting_documentation: [{ uuid: 'd1', file_name: 'cv.pdf' }],
      });

      expect(screen.getByTestId('project-complete')).toHaveTextContent('true');
    });
  });

  // waldur/waldur-homeport#129 on GitHub: the step was ticked green while a
  // request lacked its required QoS. Judged on every request — the table
  // holds one page — so one on another page counts too.
  describe('changes asked of a submitted proposal', () => {
    const unlocking = (...parts: string[]) => ({
      state: 'in_review',
      open_change_requests: [
        {
          uuid: 'r1',
          step_uuid: 's1',
          step_name: 'Review',
          message: 'Please correct',
          unlocked_parts: parts,
          due_at: null,
        },
      ],
    });
    const complete = () => screen.getByTestId('project-complete').textContent;
    beforeEach(() => {
      projectStep.required = true;
      projectStep.requiredFields = [
        'description',
        'science_fields',
        'supporting_documentation',
      ];
      onTestFinished(() => {
        projectStep.required = false;
        projectStep.requiredFields = [];
      });
    });

    it('ask nothing of a required field still locked', async () => {
      const user = userEvent.setup();
      renderStep({ changes: unlocking('field:description') });
      expect(complete()).toBe('true');
      await user.clear(screen.getByLabelText('Desc'));
      expect(complete()).toBe('false');
    });

    it('ask for a required field they unlock', () => {
      renderStep({
        changes: unlocking('field:description', 'field:science_fields'),
      });
      expect(complete()).toBe('false');
    });

    it('ask for the documents when they unlock them', async () => {
      const user = userEvent.setup();
      renderStep({ changes: unlocking('documents') });
      expect(complete()).toBe('false');
      await user.click(screen.getByRole('button', { name: 'Attach' }));
      expect(complete()).toBe('true');
    });

    it('leave a draft asked for every required field', () => {
      renderStep();
      expect(complete()).toBe('false');
    });
  });

  it('is incomplete while any request lacks a required option', async () => {
    resourceRows.current = [
      requestRow('r1', { qos: 'parallel' }),
      requestRow('r2', {}),
    ];
    renderStep();
    expect(await screen.findByTestId('requests-complete')).toHaveTextContent(
      'false',
    );
  });

  it('is complete once every request answers its required options', async () => {
    resourceRows.current = [
      requestRow('r1', { qos: 'parallel' }),
      requestRow('r2', { qos: 'long' }),
    ];
    renderStep();
    expect(await screen.findByTestId('requests-complete')).toHaveTextContent(
      'true',
    );
  });

  it('keeps the resource requests when the proposal is refetched', async () => {
    const { refetchProposal } = renderStep();
    await userEvent.click(screen.getByText('Fill'));
    expect(screen.getByTestId('resources')).toHaveTextContent('1');

    refetchProposal();

    // Emptied, the Resource requests step unticks until a page reload.
    expect(screen.getByTestId('resources')).toHaveTextContent('1');
  });

  it('only reports changes Save as draft would send as unsaved', async () => {
    renderStep();
    await waitFor(() =>
      expect(screen.getByLabelText('Desc')).toHaveValue('Saved description'),
    );
    expect(screen.getByTestId('unsaved')).toHaveTextContent('false');

    // Resource requests are saved by their own dialog.
    await userEvent.click(screen.getByText('Fill'));
    expect(screen.getByTestId('unsaved')).toHaveTextContent('false');

    await userEvent.type(screen.getByLabelText('Desc'), ' edited');
    expect(screen.getByTestId('unsaved')).toHaveTextContent('true');
  });

  it('keeps the resource requests after Save as draft', async () => {
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    const { refetchProposal } = renderStep();
    await userEvent.click(screen.getByText('Fill'));
    await userEvent.type(screen.getByLabelText('Desc'), ' edited');

    await userEvent.click(screen.getByText('Save as draft'));
    await waitFor(() =>
      expect(proposalProposalsUpdateProjectDetails).toHaveBeenCalled(),
    );
    refetchProposal({ description: 'Saved description edited' });

    expect(screen.getByTestId('resources')).toHaveTextContent('1');
  });

  it('keeps unsaved input when the proposal is refetched', async () => {
    const { refetchProposal } = renderStep();
    const input = screen.getByLabelText('Desc');
    await userEvent.clear(input);
    await userEvent.type(input, 'Typed, not saved');

    refetchProposal({ description: 'Changed elsewhere' });

    expect(input).toHaveValue('Typed, not saved');
  });

  it('counts nothing Save as draft sent as unsaved', async () => {
    vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
      {} as any,
    );
    vi.mocked(proposalProposalsAttachDocument).mockResolvedValue({} as any);
    const { refetchProposal } = renderStep();
    await waitFor(() =>
      expect(screen.getByLabelText('Desc')).toHaveValue('Saved description'),
    );
    await userEvent.type(screen.getByLabelText('Desc'), ' edited');
    await userEvent.click(screen.getByText('Attach'));

    await userEvent.click(screen.getByText('Save as draft'));
    await waitFor(() =>
      expect(proposalProposalsAttachDocument).toHaveBeenCalledTimes(1),
    );
    refetchProposal({ description: 'Saved description edited' });

    expect(screen.getByTestId('dirty')).toBeEmptyDOMElement();

    // The file is on the proposal now; a second save must not attach it again.
    await userEvent.click(screen.getByText('Save as draft'));
    await waitFor(() =>
      expect(proposalProposalsUpdateProjectDetails).toHaveBeenCalledTimes(2),
    );
    expect(proposalProposalsAttachDocument).toHaveBeenCalledTimes(1);
  });

  describe('contact emails', () => {
    const asking = {
      proposal_field_config: { field_contact_emails: 'optional' },
    };
    const sentBody = () =>
      vi.mocked(proposalProposalsUpdateProjectDetails).mock.lastCall?.[0]
        ?.body as Record<string, unknown>;

    it('are not sent while the call does not ask for them', async () => {
      // The backend refuses any while the call hides them, and the proposal
      // may hold some from before.
      vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
        {} as any,
      );
      renderStep({ changes: { contact_emails: 'old@example.org' } });
      await userEvent.click(screen.getByText('Save as draft'));
      await waitFor(() =>
        expect(proposalProposalsUpdateProjectDetails).toHaveBeenCalled(),
      );
      expect(sentBody()).not.toHaveProperty('contact_emails');
    });

    it('are sent where the call asks for them, an emptied field clearing them', async () => {
      vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
        {} as any,
      );
      renderStep({
        call: asking,
        changes: { contact_emails: 'old@example.org' },
      });
      const input = screen.getByLabelText('Contact emails');
      expect(input).toHaveValue('old@example.org');
      await userEvent.clear(input);
      await userEvent.click(screen.getByText('Save as draft'));
      await waitFor(() =>
        expect(proposalProposalsUpdateProjectDetails).toHaveBeenCalled(),
      );
      expect(sentBody()).toHaveProperty('contact_emails', '');
    });

    it('are not sent where the proposal was read without them and the field was left alone', async () => {
      // The call may have asked again since the proposal was read: an empty
      // value would clear addresses the form never showed.
      vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
        {} as any,
      );
      renderStep({ call: asking });
      expect(screen.getByLabelText('Contact emails')).toHaveValue('');
      await userEvent.click(screen.getByText('Save as draft'));
      await waitFor(() =>
        expect(proposalProposalsUpdateProjectDetails).toHaveBeenCalled(),
      );
      expect(sentBody()).not.toHaveProperty('contact_emails');
    });

    it('show the refusal of the backend on their field', async () => {
      const body = { contact_emails: ['Invalid email address: pi@example'] };
      vi.mocked(proposalProposalsUpdateProjectDetails).mockRejectedValue({
        ...body,
        data: body,
        status: 400,
      });
      const { showError, showErrorResponse, showSuccess } = useNotify();
      renderStep({ call: asking });
      await userEvent.type(
        screen.getByLabelText('Contact emails'),
        'pi@example',
      );

      await userEvent.click(screen.getByText('Save as draft'));

      await waitFor(() =>
        expect(screen.getByTestId('contact-emails-error')).toHaveTextContent(
          'Invalid email address: pi@example',
        ),
      );
      expect(showError).toHaveBeenCalledWith(
        'The project details were not saved. Invalid email address: pi@example',
      );
      expect(showErrorResponse).not.toHaveBeenCalled();
      expect(showSuccess).not.toHaveBeenCalled();
      expect(togglePanel).toHaveBeenCalledWith('step-project', true);
      expect(screen.getByTestId('dirty')).toHaveTextContent('contact_emails');
    });
  });

  describe('a checklist answer', () => {
    // The section is drawn again once the checklist arrives, with the saved
    // answer in it.
    const loadedAnswer = async () => {
      await waitFor(() =>
        expect(screen.getByLabelText('Answer')).toHaveValue('4'),
      );
      return screen.getByLabelText('Answer');
    };

    beforeEach(() => {
      vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
        data: {
          questions: [
            {
              uuid: 'q1',
              description: 'Cores',
              question_type: 'number',
              existing_answer: { answer_data: 4 },
            },
          ],
        },
      } as any);
      vi.mocked(proposalProposalsUpdateProjectDetails).mockResolvedValue(
        {} as any,
      );
    });

    it('waits for an answer its check refuses before Save as draft sends anything', async () => {
      renderStep();
      const answer = await loadedAnswer();
      expect(screen.getByTestId('refused')).toHaveTextContent('false');

      await userEvent.clear(answer);
      await userEvent.type(answer, '50');
      expect(screen.getByTestId('refused')).toHaveTextContent('true');

      await userEvent.click(screen.getByText('Save as draft'));
      expect(proposalProposalsUpdateProjectDetails).not.toHaveBeenCalled();
      expect(proposalProposalsSubmitAnswers).not.toHaveBeenCalled();
    });

    it('does not hold Save as draft back for an answer left out', async () => {
      renderStep();
      const answer = await loadedAnswer();
      await userEvent.clear(answer);
      expect(screen.getByTestId('refused')).toHaveTextContent('false');
    });

    it('marks the answer the backend refused instead of a raw error', async () => {
      // The answers are sent as one list and refused as one, the refused
      // ones keyed by position, as submit_answers returns them.
      const body = {
        0: {
          non_field_errors: [
            "Answer value '7' is not valid for the question 'Cores' (type: number).",
          ],
        },
      };
      const refusal = { ...body, data: body, status: 400 };
      vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue(refusal);
      const { showError, showErrorResponse, showSuccess } = useNotify();
      renderStep();
      const answer = await loadedAnswer();
      await userEvent.clear(answer);
      await userEvent.type(answer, '7');

      await userEvent.click(screen.getByText('Save as draft'));

      await waitFor(() =>
        expect(screen.getByTestId('answer-error')).toHaveTextContent(
          "Answer value '7' is not valid for the question 'Cores' (type: number).",
        ),
      );
      expect(proposalProposalsSubmitAnswers).toHaveBeenCalledWith(
        expect.objectContaining({
          body: [{ question_uuid: 'q1', answer_data: 7 }],
        }),
      );
      expect(showError).toHaveBeenCalledWith(
        'The answers to the application form were not saved. Correct the answers marked as invalid.',
      );
      expect(showErrorResponse).not.toHaveBeenCalled();
      expect(showSuccess).not.toHaveBeenCalled();
      // The section holding it is opened to show it.
      expect(togglePanel).toHaveBeenCalledWith('step-compliance', true);
      // Still unsaved, and the mark goes once the answer is edited.
      expect(screen.getByTestId('dirty')).toHaveTextContent('compliance_q1');
      await userEvent.clear(answer);
      await userEvent.type(answer, '3');
      expect(screen.getByTestId('answer-error')).toBeEmptyDOMElement();
    });

    it('reports a refusal of an answer that is not on screen as it came', async () => {
      // A question its dependencies hide keeps its answer, which is sent too.
      vi.mocked(proposalProposalsChecklistRetrieve).mockResolvedValue({
        data: {
          questions: [
            {
              uuid: 'q1',
              description: 'Cores',
              question_type: 'number',
              existing_answer: { answer_data: 4 },
            },
            {
              uuid: 'hidden',
              description: 'Hidden',
              question_type: 'year',
              existing_answer: { answer_data: 1850 },
            },
          ],
        },
      } as any);
      const body = { 1: { non_field_errors: ['Answer value is not valid'] } };
      const refusal = { ...body, data: body, status: 400 };
      vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue(refusal);
      const { showErrorResponse } = useNotify();
      renderStep();
      const answer = await loadedAnswer();
      await userEvent.clear(answer);
      await userEvent.type(answer, '5');

      await userEvent.click(screen.getByText('Save as draft'));

      await waitFor(() =>
        expect(showErrorResponse).toHaveBeenCalledWith(
          refusal,
          'The answers to the application form were not saved',
        ),
      );
      expect(togglePanel).not.toHaveBeenCalled();
    });

    it('reports a refusal that names no answer as it came', async () => {
      const refusal = {
        detail: 'No checklist configured for this object',
        status: 400,
      };
      vi.mocked(proposalProposalsSubmitAnswers).mockRejectedValue(refusal);
      const { showErrorResponse } = useNotify();
      renderStep();
      const answer = await loadedAnswer();
      await userEvent.clear(answer);
      await userEvent.type(answer, '5');

      await userEvent.click(screen.getByText('Save as draft'));

      await waitFor(() =>
        expect(showErrorResponse).toHaveBeenCalledWith(
          refusal,
          'The answers to the application form were not saved',
        ),
      );
    });
  });
});
