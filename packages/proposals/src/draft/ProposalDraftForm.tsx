import { ComponentType, FC, PropsWithChildren, ReactNode } from 'react';
import { useCallback, useMemo } from 'react';
import { Field, Form } from 'react-final-form';
import {
  hasUnsavedChanges,
  UnsavedChangesGuard,
  UnsavedChangesGuardProps,
} from 'waldur-form';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, ProposalReview } from 'waldur-js-client';
import { AnswerFileUploadContext } from 'waldur-projects';
import { AlertItem, ScrollContainer, useModal } from 'waldur-ui';
import { StepDefinition } from 'waldur-wizard';

import { ProposalSidebarProps } from '../applicationForm/ProposalSidebar';
import { getFieldStates } from '../configuration/projectDetailsFields';
import { useCallFixedDuration } from '../facts/projectDuration';
import { useRequestPresentation } from '../requests/requestPresentation';
import { answerErrors, getMissingComplianceAnswers } from '../stepForm/answers';
import { useProposalResourceRows } from '../useProposalResourceRows';

import { Autosave, AutosaveStatus } from './Autosave';
import { ChangeRequestNotice } from './ChangeRequestNotice';
import { hasValueSaveRefuses } from './formAnswers';
import { KeptDraft } from './KeptDraft';
import { clearKeptInTab } from './KeptInTab';
import { ProposalStepsCall } from './proposalSteps';
import { SaveConflicts } from './SaveConflicts';
import { DRAFT_FORM_MUTATORS, isSavedByDraft } from './saveDraft';
import { useProposalCanSubmit } from './useProposalCanSubmit';
import { useProposalDraft } from './useProposalDraft';
import { useProposalDraftSections } from './useProposalDraftSections';
import { useSaveProposalDraft } from './useSaveProposalDraft';

/** The page around the form: the sections, and the column beside them. */
export interface ProposalDraftFormLayout {
  Container: ComponentType<PropsWithChildren>;
  Body: ComponentType<PropsWithChildren>;
  Sidebar: ComponentType<PropsWithChildren>;
}

export interface ProposalDraftFormProps {
  proposal: Proposal;
  /** The call, read under the query key `['ProposalCall', call_uuid]`. */
  call?: ProposalStepsCall;
  /** Handed to the sections, for the reviewers' comments on a field. */
  reviews?: ProposalReview[] | null;
  /** Reloads the proposal. */
  refetch(): unknown;
  /** Whether the viewer may submit, not only edit, the proposal. */
  canSubmitProposal?: boolean;
  /** The deployment's project.science_domain feature. */
  scienceDomainsEnabled: boolean;
  /**
   * The sections, drawn by the page's own components (`createProposalSteps`).
   * Keep its identity stable, and that of the components below.
   */
  createSteps(
    call: ProposalStepsCall,
    options: { complianceRequired: boolean },
  ): StepDefinition[];
  /** What draws a card of an application form that has sections. */
  cardComponent: StepDefinition['component'];
  Layout: ProposalDraftFormLayout;
  /** What scrolls the sections, where it is not the window; keep it stable.
   * `Sidebar` needs it too. */
  scrollContainer?: ScrollContainer;
  /** `ProposalSidebar`, with the page's links and terms. */
  Sidebar: ComponentType<
    Omit<ProposalSidebarProps, 'renderStepLink' | 'scrollContainer' | 'footer'>
  >;
  /** Has the page's router ask before the form is left unsaved. */
  block: UnsavedChangesGuardProps['block'];
  /** Leaves the form once the proposal is submitted. */
  onSubmitted(): void;
  /** Deletes the draft; shown while it is one, to whoever may submit it. */
  deleteAction?: ReactNode;
  /** Said where the viewer changes the proposal for its applicant. */
  changeNote?: string;
  /**
   * Keeps what is typed and not saved yet in the tab under this key
   * (`KeptInTab`), to bring it back when the form opens again. The proposal
   * is then read under the query key `['Proposal', uuid]`.
   */
  keepInTab?: string;
  /**
   * Saves a draft as it is typed, and never over what someone else saved
   * meanwhile: the user picks. Not after it is submitted, nor for someone
   * changing it for its applicant: they save themselves. The proposal is
   * then read under the query key `['Proposal', uuid]`.
   */
  autosave?: boolean;
  /** Asks before such a change, resolving to whether to go on. */
  confirmChange?(what: ReactNode): Promise<boolean>;
}

const alwaysConfirmed = () => Promise.resolve(true);

/**
 * A proposal being filled in, or changed when changes are asked for: its
 * sections, their progress, Save as draft and Submit. The portal and the
 * Applicant workspace both show this one; how it is saved is
 * `useSaveProposalDraft`.
 *
 * Wording and currency come from `RequestPresentationProvider`.
 */
export const ProposalDraftForm: FC<ProposalDraftFormProps> = ({
  proposal,
  call,
  reviews,
  refetch,
  canSubmitProposal = true,
  scienceDomainsEnabled,
  createSteps,
  cardComponent,
  Layout,
  scrollContainer,
  Sidebar,
  block,
  onSubmitted,
  deleteAction,
  changeNote,
  keepInTab,
  autosave: savesItself = false,
  confirmChange = alwaysConfirmed,
}) => {
  const { confirm } = useModal();
  const { callVocabulary } = useRequestPresentation();

  const draft = useProposalDraft(proposal, Boolean(changeNote));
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
  const { data: resourceRows } = useProposalResourceRows(proposal.uuid);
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
    createSteps,
    cardComponent,
    scrollContainer,
  });

  const fieldStates = useMemo(
    () => getFieldStates(call?.proposal_field_config, scienceDomainsEnabled),
    [call, scienceDomainsEnabled],
  );

  const confirmSubmit = useCallback(() => {
    const changes = translate(
      'Submit the changes? Every open request for changes is answered, the parts unlocked are locked again and the proposal goes back to its evaluators.',
    );
    return confirm(
      translate('Confirmation'),
      changesRequested
        ? changeNote
          ? `${changes} ${changeNote}`
          : changes
        : callVocabulary
          ? translate('Are you sure you want to submit the proposal?')
          : translate('Are you sure you want to submit the access request?'),
    );
  }, [confirm, changesRequested, changeNote, callVocabulary]);
  const {
    formRef,
    refusedBeforeSubmit,
    refusedDocuments,
    refusedSubmit,
    saveAsDraft,
    isSaving,
    submitForm,
    conflicts,
    keepMine,
    takeTheirs,
    keptVersions,
    autosave,
    autosaveChanges,
    autosaveState,
  } = useSaveProposalDraft({
    versioned: savesItself,
    proposal,
    draft,
    fieldStates,
    refetch,
    openPanel,
    confirmSubmit,
    onSubmitted: () => {
      clearKeptInTab(keepInTab);
      onSubmitted();
    },
    callVocabulary,
  });

  const autosaves = savesItself && proposal.state === 'draft' && !changeNote;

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

        const unsaved = hasUnsavedChanges(dirtyFields, isSavedByDraft);
        const changes =
          autosaves && unsaved ? autosaveChanges(values) : undefined;
        const savePending = Boolean(changes?.fields.length || changes?.files);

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
            <Layout.Container>
              <Layout.Body>
                {changeNote && (
                  <AlertItem
                    variant="warning"
                    type="floating"
                    className="mb-4"
                    title={translate('You are editing for the applicant')}
                    body={changeNote}
                    data-testid="editing-for-applicant"
                  />
                )}
                {keepInTab && (
                  <KeptDraft
                    storageKey={keepInTab}
                    proposal={proposal}
                    checklist={checklistData}
                    versions={keptVersions}
                  />
                )}
                <SaveConflicts
                  conflicts={conflicts}
                  values={values}
                  questions={checklistData?.questions}
                  labels={call?.proposal_field_config?.labels}
                  onKeepMine={keepMine}
                  onTakeTheirs={takeTheirs}
                />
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
              </Layout.Body>

              <Layout.Sidebar>
                <Sidebar
                  steps={progressSteps}
                  onSelectStep={openFromRail}
                  resourceRows={resourceRows as any}
                  fixedDurationDays={fixedDurationDays}
                  chosenDurationMonths={values?.requested_duration_months}
                  saveAsDraft={async () => {
                    const confirmed = await confirmChange(
                      translate(
                        'Save your changes to the project details, application form and documents.',
                      ),
                    );
                    if (confirmed && !saveRefused) saveAsDraft(values);
                  }}
                  isSaving={isSaving}
                  uploading={uploading}
                  hasUnsavedChanges={unsaved}
                  saveStatus={
                    autosaves && (
                      <AutosaveStatus
                        state={autosaveState}
                        conflicts={conflicts.length}
                        pending={savePending}
                        unsaved={unsaved}
                        invalid={Boolean(changes?.invalid)}
                      />
                    )
                  }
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
                    proposal.state === 'draft' && canSubmitProposal
                      ? deleteAction
                      : undefined
                  }
                />
              </Layout.Sidebar>
            </Layout.Container>
            {autosaves && (
              <Autosave
                pending={savePending}
                paused={
                  autosaveState.saving || isSaving || submitting || uploading
                }
                values={values}
                state={autosaveState}
                save={autosave}
              />
            )}
            <UnsavedChangesGuard
              block={block}
              isTracked={isSavedByDraft}
              warnOnUnload
              message={
                keepInTab &&
                translate(
                  'Your changes are not saved. What you typed is kept in this tab and comes back when you return to this page, but files you added are not.',
                )
              }
            />
          </form>
        );
      }}
    />
  );
};
