import { useRouter } from '@uirouter/react';
import { FC, useCallback, useMemo } from 'react';
import { Field, Form } from 'react-final-form';
import { ProposalReview } from 'waldur-js-client';

import { AnswerFileUploadContext } from 'waldur-projects';
import {
  DRAFT_FORM_MUTATORS,
  isSavedByDraft,
  useProposalDraft,
  useProposalDraftSections,
  useSaveProposalDraft,
} from 'waldur-proposals';
import { AlertItem } from 'waldur-ui';
import { StepDefinition } from 'waldur-wizard';

import { hasUnsavedChanges, NavigationBlocker } from '@/form/NavigationBlocker';
import { SidebarLayout } from '@/form/SidebarLayout';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useCallFixedDuration } from '@/proposals/callQueries';
import { requestListState, usesCallVocabulary } from '@/proposals/presentation';
import { useProposalCanSubmit } from '@/proposals/useProposalCanSubmit';
import { useProposalResourceRows } from '@/proposals/useProposalResourceRows';

import {
  applicantChangeNote,
  useActingForApplicant,
  useConfirmApplicantChange,
} from '../actingForApplicant';

import { ChangeRequestNotice } from './ChangeRequestNotice';
import { ComplianceCardStep } from './ComplianceCardStep';
import {
  answerErrors,
  getMissingComplianceAnswers,
  hasValueSaveRefuses,
} from './complianceUtils';
import { DeleteDraftAction } from './DeleteDraftAction';
import { getFieldStates } from './proposalFields';
import { ProposalSidebar } from './ProposalSidebar';
import { createProposalSteps } from './steps';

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
    changeRequests,
    changesRequested,
    uploadAnswerFile,
    // Save as draft and Submit wait for a file still uploading.
    uploading,
  } = draft;

  // Every request, not the page the table shows: the duration is the longest
  // of all of them.
  const { data: resourceRows } = useProposalResourceRows(proposal_uuid);
  const {
    getPageSteps,
    isStepCompleted,
    showsCompliance,
    isPanelOpen,
    togglePanel,
    openPanel,
    openFromRail,
    goToQuestion,
  } = useProposalDraftSections({
    proposal,
    call,
    draft,
    resourceRows,
    createSteps: createProposalSteps,
    cardComponent: ComplianceCardStep,
  });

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

        const pageSteps = getPageSteps(values, refusedAnswers);
        const progressSteps = pageSteps.filter(
          (step) => !step.params?.card?.textOnly,
        );

        const isCompleted = (step: StepDefinition) =>
          isStepCompleted(step, values, refusedAnswers);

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
                          isCompleted: isCompleted(step),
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
                  completedSteps={progressSteps.map(isCompleted)}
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
