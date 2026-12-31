import { useRouter } from '@uirouter/react';
import { FC, useCallback, useMemo } from 'react';
import { Field, Form } from 'react-final-form';
import { ProposalReview } from 'waldur-js-client';

import { AnswerFileUploadContext } from 'waldur-projects';
import {
  COMPLIANCE_STEP,
  DRAFT_FORM_MUTATORS,
  getComplianceCards,
  getQuestionStep,
  isComplianceComplete,
  isSavedByDraft,
  useProposalDraft,
  useSaveProposalDraft,
} from 'waldur-proposals';
import { AlertItem } from 'waldur-ui';
import { StepDefinition } from 'waldur-wizard';

import { useAccordionUrlState } from '@/core/useAccordionUrlState';
import { hasUnsavedChanges, NavigationBlocker } from '@/form/NavigationBlocker';
import { SidebarLayout } from '@/form/SidebarLayout';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useCallFixedDuration } from '@/proposals/callQueries';
import { requestListState, usesCallVocabulary } from '@/proposals/presentation';
import { isRequestComplete } from '@/proposals/requestedResourceOptions';
import { useProposalCanSubmit } from '@/proposals/useProposalCanSubmit';
import { useProposalResourceRows } from '@/proposals/useProposalResourceRows';

import {
  applicantChangeNote,
  useActingForApplicant,
  useConfirmApplicantChange,
} from '../actingForApplicant';
import {
  anyFieldUnlocked,
  isFieldEditable,
  isPartEditable,
} from '../changeRequests';
import { useOpenFromRail } from '../useOpenFromRail';

import { ChangeRequestNotice } from './ChangeRequestNotice';
import {
  answerErrors,
  getMissingComplianceAnswers,
  hasRequiredComplianceQuestion,
  hasValueSaveRefuses,
} from './complianceUtils';
import { DeleteDraftAction } from './DeleteDraftAction';
import {
  getFieldStates,
  getMinimumDocuments,
  isProposalFieldFilled,
} from './proposalFields';
import { ProposalSidebar } from './ProposalSidebar';
import {
  areRequestAnswersComplete,
  useRequestAnswersCompletion,
} from './resource-requests-step/requestAnswers';
import { createComplianceCardStep, createProposalSteps } from './steps';
import { useGoToComplianceQuestion } from './useGoToComplianceQuestion';

export const ProposalSubmissionStep: FC<{
  proposal;
  call?;
  reviews?: ProposalReview[];
  refetch;
  /** Whether the viewer may submit, not only edit, the proposal. */
  canSubmitProposal?: boolean;
}> = ({ proposal, call, reviews, refetch, canSubmitProposal = true }) => {
  const { confirm } = useModal();
  const router = useRouter();
  // Staff or the call team editing a submitted proposal whose changes were
  // asked for: every save changes what the applicant submitted.
  const actingForApplicant = useActingForApplicant(proposal);
  const confirmApplicantChange = useConfirmApplicantChange(proposal);

  const proposal_uuid = proposal.uuid;

  const draft = useProposalDraft(proposal, actingForApplicant);
  const {
    checklistData,
    initialValues,
    complianceParts,
    changeRequests,
    changesRequested,
    uploadAnswerFile,
    // Save as draft and Submit wait for a file still uploading.
    uploading,
  } = draft;

  // Only add compliance step if checklist has questions
  const shouldAddComplianceStep =
    checklistData &&
    checklistData.questions &&
    checklistData.questions.length > 0;

  const complianceRequired = hasRequiredComplianceQuestion(
    checklistData?.questions,
  );

  // Calculate steps based on whether proposal has meaningful compliance checklist
  const formSteps = useMemo(() => {
    // The compliance step is driven by the checklist query rather than the
    // call's own flag, so a synthetic value stands in for it; the field config
    // comes from the real call.
    return createProposalSteps(
      {
        compliance_checklist: shouldAddComplianceStep ? 'exists' : undefined,
        proposal_field_config: call?.proposal_field_config,
      },
      { complianceRequired },
    );
  }, [shouldAddComplianceStep, complianceRequired, call]);
  // Changes asked of a submitted proposal reopen only the sections holding
  // a part they unlock; a draft shows them all.
  const shownSteps = useMemo(() => {
    if (!changesRequested) return formSteps;
    const unlocked = (part: string) => isPartEditable(proposal, part);
    const shown: Record<string, boolean> = {
      'step-general': true,
      'step-project': anyFieldUnlocked(changeRequests) || unlocked('documents'),
      [COMPLIANCE_STEP]: unlocked('compliance'),
      'step-resource-requests': unlocked('resources'),
      'step-team': unlocked('team'),
    };
    return formSteps.filter((step) => shown[step.id] ?? false);
  }, [formSteps, changesRequested, changeRequests, proposal]);

  // Get panel IDs for accordion URL state management
  const panelIds = useMemo(
    () =>
      shownSteps.flatMap((step) =>
        step.id === COMPLIANCE_STEP && complianceParts
          ? complianceParts.map((part) => part.id)
          : step.id,
      ),
    [shownSteps, complianceParts],
  );

  // Manage accordion open/closed state via URL query params.
  // Project details is open on arrival: it holds the first fields the
  // applicant has to fill in, so an all-collapsed page gives no hint of where
  // to start. An explicit `panels` param in the URL still wins.
  const { isPanelOpen, togglePanel } = useAccordionUrlState(panelIds, [
    'step-project',
  ]);
  // Picking a section in Progress opens it, as well as scrolling to it.
  // Details overview does not fold: there is nothing to open.
  const isSectionOpen = useCallback(
    (id: string) => id === 'step-general' || isPanelOpen(id),
    [isPanelOpen],
  );
  const openPanel = useCallback(
    (id: string) => togglePanel(id, true),
    [togglePanel],
  );
  const openFromRail = useOpenFromRail(isSectionOpen, openPanel);
  const stepOfQuestion = useCallback(
    (uuid: string) => getQuestionStep(complianceParts, uuid),
    [complianceParts],
  );
  const goToQuestion = useGoToComplianceQuestion(
    isSectionOpen,
    openPanel,
    stepOfQuestion,
  );
  const showsCompliance = shownSteps.some(
    (step) => step.id === COMPLIANCE_STEP,
  );

  const fieldStates = useMemo(
    () => getFieldStates(call?.proposal_field_config),
    [call],
  );

  const confirmSubmit = useCallback(() => {
    const changes = translate(
      'Submit the changes? Every open request for changes is answered, the parts unlocked are locked again and the proposal goes back to its evaluators.',
    );
    return confirm(
      translate('Confirmation'),
      changesRequested
        ? actingForApplicant
          ? `${changes} ${applicantChangeNote()}`
          : changes
        : usesCallVocabulary()
          ? translate('Are you sure you want to submit the proposal?')
          : translate('Are you sure you want to submit the access request?'),
    );
  }, [confirm, changesRequested, actingForApplicant]);
  // Leave the edit page rather than mutating it in place: on submit the
  // proposal flips out of 'draft', which would swap the form for the
  // read-only view and pop the stepper in above — a jarring live update.
  // Send the applicant to their proposals list instead.
  const onSubmitted = useCallback(() => {
    router.stateService.go(requestListState());
  }, [router]);
  const {
    formRef,
    refusedBeforeSubmit,
    refusedDocuments,
    refusedSubmit,
    saveAsDraft,
    isSaving,
    submitForm,
  } = useSaveProposalDraft({
    proposal,
    draft,
    fieldStates,
    refetch,
    openPanel,
    confirmSubmit,
    onSubmitted,
    callVocabulary: usesCallVocabulary(),
  });

  // Every request, not the page the table shows: the duration is the longest
  // of all of them.
  const { data: resourceRows } = useProposalResourceRows(proposal_uuid);
  // Whether each request has answered the questions its offering asks.
  const requestAnswersCompleted = useRequestAnswersCompletion(
    proposal_uuid,
    resourceRows,
  );
  const fixedDurationDays = useCallFixedDuration(proposal.call_uuid);
  const { data: canSubmit } = useProposalCanSubmit(proposal);

  return (
    <Form
      onSubmit={submitForm}
      mutators={DRAFT_FORM_MUTATORS}
      initialValues={initialValues}
      // initialValues is rebuilt whenever the proposal or checklist is refetched
      // (after Save as draft, or on a revisit). Without this the reset drops
      // unsaved input and empties the lists the steps tick against.
      keepDirtyOnReinitialize
      render={({
        handleSubmit,
        submitting,
        form,
        values,
        dirtyFields,
        hasValidationErrors,
        errors,
        submitErrors,
        dirtyFieldsSinceLastSubmit,
      }) => {
        // Store form reference for use in effects
        formRef.current = form;
        // A value the form refuses is not sent by Save as draft either.
        const saveRefused = hasValueSaveRefuses(form, checklistData?.questions);
        // An answer the server refused on the last save or submit counts as
        // invalid until it is edited, as its field shows it: it is not stored.
        const refusedAnswers = answerErrors(
          errors,
          submitErrors,
          dirtyFieldsSinceLastSubmit,
        );

        // A card its conditions hide, or with nothing to show, drops out
        // with its Progress entry.
        const pageSteps = complianceParts
          ? shownSteps.flatMap((step) =>
              step.id === COMPLIANCE_STEP
                ? getComplianceCards(
                    complianceParts,
                    checklistData.questions,
                    values,
                    checklistData.checklist?.name ||
                      translate('Application form'),
                    refusedAnswers,
                  ).map(createComplianceCardStep)
                : step,
            )
          : shownSteps;
        const progressSteps = pageSteps.filter(
          (step) => !step.params?.card?.textOnly,
        );

        const isStepCompleted = (step: StepDefinition): boolean => {
          if (step.params?.card) {
            return step.params.card.completed;
          }
          // Special handling for compliance step - real-time client-side validation
          if (step.id === COMPLIANCE_STEP) {
            return isComplianceComplete(checklistData, values, refusedAnswers);
          }
          // A row on its own is not a request. Attaching an offering creates
          // one asking for nothing, which would otherwise tick this step green
          // and let the applicant submit a proposal awarded zero of everything
          // — validate_requested_amounts_present refuses exactly that. A
          // required option of the offering left unanswered (a QoS, say) is
          // refused the same way.
          // Judged on every request: resources_init holds only the rows the
          // table last fetched (one page, the filtered offering, the first page
          // in templates mode). The full list is the query every add, edit
          // and delete already invalidates; the table's rows stand in until it
          // loads.
          if (step.id === 'step-resource-requests') {
            const rows = resourceRows ?? values?.resources_init ?? [];
            return (
              rows.length > 0 &&
              rows.every(isRequestComplete) &&
              areRequestAnswersComplete(rows, requestAnswersCompleted)
            );
          }
          if (step.required && step.requiredFields?.length) {
            // Of a submitted proposal, only what the changes asked for unlock,
            // as the backend judges it: a gap in a field still locked is not
            // the applicant's to fill.
            return step.requiredFields.every(
              (fieldName) =>
                !isFieldEditable(proposal, fieldName) ||
                isProposalFieldFilled(
                  fieldName,
                  values,
                  proposal,
                  getMinimumDocuments(call?.proposal_field_config),
                ),
            );
          }
          return true;
        };

        return (
          // The answers are checked by the form, not the browser: a URL,
          // email or year input would otherwise cancel Submit on its own
          // rules, with no message where the section is closed.
          <form
            onSubmit={(event) => {
              refusedBeforeSubmit.current = answerErrors(
                undefined,
                submitErrors,
                dirtyFieldsSinceLastSubmit,
              );
              return handleSubmit(event);
            }}
            noValidate
          >
            {/* Filled through change() rather than an input, so registered
                here: keepDirtyOnReinitialize only keeps registered fields. */}
            <Field
              name="resources_init"
              subscription={{}}
              render={() => null}
            />
            <Field name="users" subscription={{}} render={() => null} />
            <SidebarLayout.Container fluid>
              <SidebarLayout.Body>
                {actingForApplicant && (
                  <AlertItem
                    variant="warning"
                    type="floating"
                    className="mb-4"
                    title={translate('You are editing for the applicant')}
                    body={applicantChangeNote()}
                    data-testid="editing-for-applicant"
                  />
                )}
                {changesRequested && (
                  <ChangeRequestNotice
                    changeRequests={changeRequests}
                    callUuid={proposal.call_uuid}
                    className="mb-4"
                  />
                )}
                <AnswerFileUploadContext.Provider value={uploadAnswerFile}>
                  {pageSteps.map((step) => (
                    <div key={step.id}>
                      <step.component
                        id={step.id}
                        title={step.label}
                        params={{
                          ...step.params,
                          proposal,
                          call,
                          refetch,
                          reviews,
                          form,
                          change: form.change,
                          values,
                          isCompleted: isStepCompleted(step),
                          isRequired: step.required,
                          isOpen: isPanelOpen(step.id),
                          refusedDocuments,
                          answerErrors: refusedAnswers,
                          onToggle: (isOpen: boolean) =>
                            togglePanel(step.id, isOpen),
                        }}
                      />
                    </div>
                  ))}
                </AnswerFileUploadContext.Provider>
              </SidebarLayout.Body>

              <SidebarLayout.Sidebar>
                <ProposalSidebar
                  steps={progressSteps}
                  onSelectStep={openFromRail}
                  resourceRows={resourceRows as any}
                  fixedDurationDays={fixedDurationDays}
                  chosenDurationMonths={values?.requested_duration_months}
                  saveAsDraft={async () => {
                    const confirmed = await confirmApplicantChange(
                      translate(
                        'Save your changes to the project details, application form and documents.',
                      ),
                    );
                    if (confirmed && !saveRefused) saveAsDraft(values);
                  }}
                  isSaving={isSaving}
                  uploading={uploading}
                  hasUnsavedChanges={hasUnsavedChanges(
                    dirtyFields,
                    isSavedByDraft,
                  )}
                  editable={proposal.state === 'draft' || changesRequested}
                  changesRequested={changesRequested}
                  submitting={submitting}
                  completedSteps={progressSteps.map(isStepCompleted)}
                  hasValidationErrors={hasValidationErrors}
                  hasRefusedValues={saveRefused}
                  canSubmit={canSubmit}
                  refusedSubmit={refusedSubmit}
                  canSubmitProposal={canSubmitProposal}
                  missingAnswers={
                    showsCompliance
                      ? getMissingComplianceAnswers(
                          checklistData?.questions,
                          values,
                          refusedAnswers,
                        )
                      : undefined
                  }
                  onSelectMissingAnswer={goToQuestion}
                  deleteAction={
                    proposal.state === 'draft' && canSubmitProposal ? (
                      <DeleteDraftAction proposal={proposal} />
                    ) : undefined
                  }
                />
              </SidebarLayout.Sidebar>
            </SidebarLayout.Container>
            <NavigationBlocker
              exiting="proposals.manage-proposal"
              isTracked={isSavedByDraft}
              warnOnUnload
            />
          </form>
        );
      }}
    />
  );
};
