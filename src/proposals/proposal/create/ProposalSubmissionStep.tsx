import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@uirouter/react';
import { pick } from 'es-toolkit/compat';
import { FORM_ERROR, Mutator } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Field, Form } from 'react-final-form';
import {
  proposalProposalsAttachDocument,
  proposalProposalsChecklistRetrieve,
  proposalProposalsSubmit,
  proposalProposalsSubmitAnswers,
  proposalProposalsSubmitChanges,
  proposalProposalsUpdateProjectDetails,
  proposalProposalsUploadAnswerFile,
  ProposalReview,
} from 'waldur-js-client';

import { AnswerFileUploadContext, usePendingUploads } from 'waldur-projects';
import {
  COMPLIANCE_STEP,
  documentDisplayName,
  duplicatesOfAttached,
  getComplianceCards,
  getComplianceParts,
  getQuestionStep,
  type RefusedDocument,
  toScienceFieldRows,
  toScienceFieldsBody,
} from 'waldur-proposals';
import { AlertItem } from 'waldur-ui';
import { StepDefinition } from 'waldur-wizard';

import { formDataOptions } from '@/core/api';
import { SHORT_STALE_TIME } from '@/core/constants';
import {
  getErrorBody,
  getFieldErrorMessages,
} from '@/core/ErrorMessageFormatter';
import { useAccordionUrlState } from '@/core/useAccordionUrlState';
import { hasUnsavedChanges, NavigationBlocker } from '@/form/NavigationBlocker';
import { SidebarLayout } from '@/form/SidebarLayout';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { useCallFixedDuration } from '@/proposals/callQueries';
import { usesCallVocabulary, requestListState } from '@/proposals/presentation';
import { isRequestComplete } from '@/proposals/requestedResourceOptions';
import {
  invalidateProposalCanSubmit,
  useProposalCanSubmit,
} from '@/proposals/useProposalCanSubmit';
import { useProposalResourceRows } from '@/proposals/useProposalResourceRows';
import { useNotify } from '@/store/notify';

import {
  applicantChangeNote,
  useActingForApplicant,
  useConfirmApplicantChange,
} from '../actingForApplicant';
import { toAnswerFileUploader } from '../answerFileUploader';
import {
  anyFieldUnlocked,
  getOpenChangeRequests,
  isPartEditable,
} from '../changeRequests';
import { useOpenFromRail } from '../useOpenFromRail';

import { ChangeRequestNotice } from './ChangeRequestNotice';
import {
  answerErrors,
  complianceErrorsByField,
  clearedFillIns,
  extractComplianceAnswers,
  withAutofillValues,
  getMissingComplianceAnswers,
  hasRequiredComplianceQuestion,
  hasValueSaveRefuses,
  phoneNumbersLeftOut,
  proposalChecklistKey,
  submitRefusals,
  unansweredQuestionErrors,
  unsentChangesMessage,
  withoutRefusedPhoneNumbers,
} from './complianceUtils';
import { DeleteDraftAction } from './DeleteDraftAction';
import {
  getFieldStates,
  isFieldVisible,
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

// Check if compliance checklist is complete based on current form values:
// every required question answered, and no answer refused (`errors`, see
// answerErrors).
const isComplianceComplete = (
  checklistData: any,
  formValues: Record<string, any>,
  errors?: Record<string, unknown>,
): boolean => {
  if (!checklistData?.questions?.length) {
    return true; // No questions = complete
  }

  // Nothing to complete: an optional checklist never reads as done, or the
  // tick sits next to "0/N answered".
  if (!hasRequiredComplianceQuestion(checklistData.questions)) {
    return false;
  }

  return !getMissingComplianceAnswers(
    checklistData.questions,
    formValues,
    errors,
  ).length;
};

// The science fields are sent without the rows the applicant added but left
// without a sub-domain.
//
// Contact emails are sent only where the call asks for them: the backend
// refuses any while the call hides them, and the proposal may still hold some
// from before the call stopped asking. Where it asks, an emptied field is sent
// as empty, which clears them; the form would otherwise leave it out. Not when
// the loaded proposal left them out and the field was not filled in: the
// call may have asked again since the proposal was read, and an empty value
// would clear addresses the form never showed, or be refused where they are
// locked.
const toProjectDetailsBody = (
  formValues: any,
  fieldStates: ReturnType<typeof getFieldStates>,
  proposal: object | undefined,
) => {
  const { contact_emails, ...rest } = formValues;
  const sendsContactEmails =
    isFieldVisible(fieldStates, 'contact_emails') &&
    (Boolean(proposal && 'contact_emails' in proposal) ||
      contact_emails !== undefined);
  return {
    ...rest,
    ...(sendsContactEmails ? { contact_emails: contact_emails ?? '' } : {}),
    science_fields: toScienceFieldsBody(formValues.science_fields),
  };
};

interface AttachedDocuments {
  uploaded: File[];
  refused: { file: File; error: unknown }[];
  /** Why the compliance answers were refused, when they were. */
  complianceError?: unknown;
  /** The refusal per field, when the backend named the answers it refused. */
  complianceFieldErrors?: Record<string, string[]>;
}

const NOTHING_ATTACHED: AttachedDocuments = { uploaded: [], refused: [] };

/** A file the backend would not take: a duplicate, a wrong type. */
const isRefusal = (error: any) => error?.status === 400;

// Project details fields whose refusal the backend words for the field
// itself: it is shown under the field, as well as in the notice.
const DETAIL_FIELDS_WITH_OWN_ERRORS = ['contact_emails'];

/** The refused Project details fields, each with why, or nothing. */
const detailFieldErrors = (
  error: unknown,
): Record<string, string> | undefined => {
  if (!isRefusal(error)) return undefined;
  const errors = Object.fromEntries(
    DETAIL_FIELDS_WITH_OWN_ERRORS.map((field) => [
      field,
      getFieldErrorMessages(error, field).join(' '),
    ]).filter(([, message]) => message),
  );
  return Object.keys(errors).length ? errors : undefined;
};

const describeRefusedDocument = ({
  file,
  error,
}: AttachedDocuments['refused'][number]): RefusedDocument => ({
  name: file.name,
  // The message for the file field reads on its own, without the status
  // and the field's name in front of it.
  reason: getFieldErrorMessages(error, 'file').join(' ') || undefined,
});

/**
 * Uploads the pending files one at a time, so a file repeated within one save
 * is refused like one the proposal already holds. A refusal does not stop the
 * others: the caller reports each refused file by name and keeps it pending.
 * Anything else (the session gone, the server down) fails the save as before.
 */
const attachDocuments = async (
  proposal_uuid,
  supporting_documentation,
): Promise<AttachedDocuments> => {
  const files: File[] = Object.values(supporting_documentation || {});
  const result: AttachedDocuments = { uploaded: [], refused: [] };
  for (const file of files) {
    try {
      await proposalProposalsAttachDocument({
        path: { uuid: proposal_uuid },
        body: { file },
        ...formDataOptions,
      });
      result.uploaded.push(file);
    } catch (error) {
      if (!isRefusal(error)) {
        throw error;
      }
      result.refused.push({ file, error });
    }
  }
  return result;
};

const submitComplianceAnswers = async (
  proposal_uuid: string,
  formData: Record<string, unknown>,
  checklistData?: Parameters<typeof extractComplianceAnswers>[1],
): Promise<
  Pick<AttachedDocuments, 'complianceError' | 'complianceFieldErrors'>
> => {
  const complianceAnswers = [
    ...extractComplianceAnswers(formData, checklistData),
    ...clearedFillIns(checklistData?.questions ?? [], formData),
  ];

  if (complianceAnswers.length > 0) {
    try {
      await proposalProposalsSubmitAnswers({
        path: { uuid: proposal_uuid },
        body: complianceAnswers,
      });
    } catch (error) {
      // Refused answers don't hold back the rest of the save; the caller
      // reports them instead of a success, on the fields they name.
      return {
        complianceError: error,
        complianceFieldErrors: isRefusal(error)
          ? complianceErrorsByField(getErrorBody(error), complianceAnswers)
          : undefined,
      };
    }
  }
  return {};
};

// What only Save as draft or Submit sends. Resource requests and the team are
// saved by their own dialogs; the form just mirrors them for the step ticks.
const MIRRORED_FIELDS = ['resources', 'resources_init', 'users'];
// The science fields and a checklist's repeating groups are field arrays.
// Save as draft is not the form's submit, so it marks the answers the backend
// refused through a mutator, as a refused submit would: each shows its error
// until it is edited (dirtySinceLastSubmit).
const FORM_MUTATORS: Record<string, Mutator> = {
  ...arrayMutators,
  setSubmitErrors: ([errors, sent], state) => {
    state.formState.submitErrors = errors;
    state.formState.lastSubmittedValues = errors ? { ...sent } : undefined;
  },
  // A field shows its error once touched, as after a submit: one the backend
  // refused may never have been left by the applicant.
  touchFields: ([names], state) => {
    (names as string[]).forEach((name) => {
      if (state.fields[name]) state.fields[name].touched = true;
    });
  },
};
const isSavedByDraft = (field: string) =>
  !MIRRORED_FIELDS.some(
    (name) =>
      field === name ||
      field.startsWith(`${name}.`) ||
      field.startsWith(`${name}[`),
  );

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

  const { showError, showErrorResponse, showRedirectMessage, showSuccess } =
    useNotify();

  const queryClient = useQueryClient();
  const proposal_uuid = proposal.uuid;

  // Query the proposal checklist with all questions (including hidden ones for real-time validation)
  const { data: checklistData } = useQuery({
    queryKey: proposalChecklistKey(proposal_uuid),
    queryFn: () =>
      proposalProposalsChecklistRetrieve({
        path: { uuid: proposal_uuid },
        query: { include_all: true },
      })
        .then((response) => response.data)
        .catch((err) => {
          // If 400 with "No checklist configured", return null
          if (
            err.response?.status === 400 &&
            err.response?.data?.detail?.includes('No checklist configured')
          ) {
            return null;
          }
          throw err;
        }),
    refetchOnWindowFocus: false,
    staleTime: SHORT_STALE_TIME,
  });

  const initialValues = useMemo(() => {
    const baseValues = {
      name: proposal.name,
      description: proposal.description,
      project_summary: proposal.project_summary,
      science_fields: toScienceFieldRows(proposal.science_fields),
      // Left out of the proposal for whoever may not read them.
      contact_emails: proposal.contact_emails,
      // One of the call's allowed_duration_months; null where it offers none.
      requested_duration_months: proposal.requested_duration_months ?? null,
      resources: [],
      resources_init: [], // Temporary field to hold current resource requests
      users: [],
    };

    // Add compliance answers to initial values if available
    if (checklistData?.questions) {
      checklistData.questions.forEach((question) => {
        // As the API keeps it, a single select's `[uuid]` too: the question
        // field holds it that way, and so do the visibility rules.
        baseValues[`compliance_${question.uuid}`] =
          question.existing_answer?.answer_data ?? null;
      });
    }

    // An unanswered question may suggest the applicant's profile value,
    // where the applicant can still change the answers. Never for someone
    // changing them on the applicant's behalf: the backend sends them none
    // either, and their own details must not end up in the proposal.
    return checklistData?.questions &&
      isPartEditable(proposal, 'compliance') &&
      !actingForApplicant
      ? withAutofillValues(checklistData.questions, baseValues)
      : baseValues;
  }, [proposal, checklistData, actingForApplicant]);

  // Only add compliance step if checklist has questions
  const shouldAddComplianceStep =
    checklistData &&
    checklistData.questions &&
    checklistData.questions.length > 0;

  const complianceRequired = hasRequiredComplianceQuestion(
    checklistData?.questions,
  );

  // A form with sections has a card per section in place of the single
  // compliance step.
  const complianceParts = useMemo(
    () => getComplianceParts(checklistData?.questions),
    [checklistData],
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
  const fieldStates = useMemo(
    () => getFieldStates(call?.proposal_field_config),
    [call],
  );

  // Changes asked of a submitted proposal reopen only the sections holding
  // a part they unlock; a draft shows them all.
  const changeRequests = useMemo(
    () => getOpenChangeRequests(proposal),
    [proposal],
  );
  const changesRequested = changeRequests.length > 0;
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

  // A file picked for a question is uploaded at once, and the answer names
  // the stored file: Save as draft then sends only the answers.
  const answerFileUploader = useMemo(
    () =>
      toAnswerFileUploader((body) =>
        proposalProposalsUploadAnswerFile({
          path: { uuid: proposal_uuid },
          body,
          ...formDataOptions,
        }),
      ),
    [proposal_uuid],
  );
  // Save as draft and Submit wait for a file still uploading.
  const { upload: uploadAnswerFile, uploading } =
    usePendingUploads(answerFileUploader);

  // Store form reference for updating fields after save
  const formRef = useRef<any>(null);
  // The server's refusals standing when Submit was pressed: a submit clears
  // them as it starts, and one cancelled at its confirmation keeps them.
  const refusedBeforeSubmit = useRef<Record<string, unknown>>({});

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

  // What Save as draft sent becomes the form's starting point, so none of it
  // counts as unsaved. keepDirtyOnReinitialize would otherwise hold on to it
  // after the refetch, and the next save would attach the same files again.
  // Anything typed or dropped while the save ran stays unsaved. The mirrored
  // lists keep their empty start: pristine, the next refetch would empty them.
  // A file answer names files uploaded when they were picked, so it is saved
  // as it was sent and reads as saved from then on.
  const releaseUploaded = (uploaded: File[]) => {
    const form = formRef.current;
    if (!form) return;
    const pending: File[] = Object.values(
      form.getState().values.supporting_documentation || {},
    );
    const left = pending.filter((file) => !uploaded.includes(file));
    form.change('supporting_documentation', left.length ? left : undefined);
  };
  const markSaved = (saved: any, uploaded: File[]) => {
    const form = formRef.current;
    if (!form) return;
    form.batch(() => {
      form.initialize({
        ...saved,
        ...pick(form.getState().initialValues, MIRRORED_FIELDS),
        supporting_documentation: undefined,
      });
      releaseUploaded(uploaded);
    });
  };

  // What a save sends: everything of a draft, and of a proposal sent back
  // for changes only the parts unlocked.
  const saveEditableParts = useCallback(
    async (formValues: any): Promise<AttachedDocuments> => {
      if (!changesRequested || anyFieldUnlocked(changeRequests)) {
        await proposalProposalsUpdateProjectDetails({
          path: { uuid: proposal_uuid },
          body: toProjectDetailsBody(formValues, fieldStates, proposal),
        });
      }
      const compliance = isPartEditable(proposal, 'compliance')
        ? await submitComplianceAnswers(
            proposal_uuid,
            formValues,
            checklistData,
          )
        : {};
      const attached = isPartEditable(proposal, 'documents')
        ? await attachDocuments(
            proposal_uuid,
            formValues.supporting_documentation,
          )
        : NOTHING_ATTACHED;
      return { ...attached, ...compliance };
    },
    [
      proposal,
      proposal_uuid,
      changesRequested,
      changeRequests,
      checklistData,
      fieldStates,
    ],
  );

  // A refused file, named with why, as the backend wrote it: under the
  // uploader until the next save, and in the save's notice.
  const [refusedDocuments, setRefusedDocuments] = useState<RefusedDocument[]>(
    [],
  );

  // Why the last submit was refused, kept by the Submit button until the next
  // save or submit: the notice is gone before a long file is replaced.
  const [refusedSubmit, setRefusedSubmit] = useState<string[]>([]);

  // The call as the form has it may be older than the limit that refused:
  // re-read, so the form states the one that holds now.
  const reloadCall = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: ['ProposalCall', proposal.call_uuid],
      }),
    [queryClient, proposal.call_uuid],
  );

  // One notice, whether one file was refused or a whole folder of them.
  // A save that kept the rest says so, in place of its success notice.
  const reportRefusedDocuments = useCallback(
    (refused: AttachedDocuments['refused'], restSaved: boolean) => {
      if (!refused.length) return;
      const described = refused.map(describeRefusedDocument);
      const rest = restSaved
        ? ` ${translate('The rest of your changes were saved.')}`
        : '';
      if (described.every((item) => item.reason)) {
        showError(
          described
            .map(({ name, reason }) =>
              translate('{file} was not attached. {reason}', {
                file: name,
                reason,
              }),
            )
            .join(' ') + rest,
        );
        return;
      }
      const names = refused.map(({ file }) => file.name).join(', ');
      showErrorResponse(
        refused[0].error,
        (refused.length === 1
          ? translate('{file} was not attached', { file: names })
          : translate('{count} files were not attached: {files}', {
              count: refused.length,
              files: names,
            })) + rest,
      );
    },
    [showError, showErrorResponse],
  );

  // What a save leaves behind once the backend has it: the compliance answers
  // re-read, the proposal refetched, and only then the uploaded files taken
  // out of the form, or the step would read incomplete in between.
  const settleSaved = useCallback(
    async (formValues: any, uploaded: File[]) => {
      await queryClient.invalidateQueries({
        queryKey: ['ProposalChecklist', proposal_uuid],
      });
      if (refetch) await refetch();
      // Reloaded on its own too: a refused submit reloads only the verdict,
      // and a proposal whose verdict reads as before keeps its old object,
      // which would leave that refusal in place.
      await invalidateProposalCanSubmit(queryClient, proposal_uuid);
      markSaved(formValues, uploaded);
    },
    // markSaved reads the form through a ref and needs no dependency.

    [queryClient, proposal_uuid, refetch],
  );

  // A refused file leaves the pending list: saving it again would be
  // refused again. A copy of a document the proposal holds is reported as
  // one; any other is named under the uploader with why, for the applicant
  // to replace. Returns how many of those there are.
  const settleAttached = useCallback(
    async (
      formValues: any,
      { uploaded, refused }: AttachedDocuments,
      restSaved = false,
    ): Promise<number> => {
      const duplicates = await duplicatesOfAttached(
        refused.map(({ file }) => file),
        uploaded,
        proposal.supporting_documentation ?? [],
      );
      await settleSaved(formValues, [
        ...uploaded,
        ...refused.map(({ file }) => file),
      ]);
      if (duplicates.length) {
        const names = duplicates.map((file) => documentDisplayName(file.name));
        showError(
          duplicates.length === 1
            ? translate(
                '{file} was not attached: the proposal already has a document with the same content.',
                { file: names[0] },
              )
            : translate(
                '{files} were not attached: the proposal already has documents with the same content.',
                { files: names.join(', ') },
              ),
        );
      }
      const remaining = refused.filter(
        ({ file }) => !duplicates.includes(file),
      );
      setRefusedDocuments(remaining.map(describeRefusedDocument));
      reportRefusedDocuments(remaining, restSaved);
      if (remaining.length) reloadCall();
      return remaining.length;
    },
    [
      proposal.supporting_documentation,
      settleSaved,
      reportRefusedDocuments,
      reloadCall,
      showError,
    ],
  );

  // What a save left on the server: refused compliance answers keep their
  // last saved values as the form's start, so they still count as unsaved
  // and can be corrected and saved again.
  const savedPart = (
    formValues: any,
    { complianceError }: AttachedDocuments,
  ) => {
    if (!complianceError) return formValues;
    const initial = formRef.current?.getState().initialValues || {};
    return Object.fromEntries(
      Object.entries(formValues).map(([key, value]) => [
        key,
        key.startsWith('compliance_') ? initial[key] : value,
      ]),
    );
  };

  // Opens the cards these answers are in, by the checklist as last read. Not
  // once the page is left: the open cards are kept in the URL.
  const isLeft = useRef(false);
  useEffect(() => {
    isLeft.current = false;
    return () => {
      isLeft.current = true;
    };
  }, []);
  const openAnswers = useCallback(
    (fields: string[]) => {
      if (isLeft.current) return;
      const checklist: any = queryClient.getQueryData(
        proposalChecklistKey(proposal_uuid),
      );
      const parts = getComplianceParts(checklist?.questions);
      const steps = fields.map((field) =>
        getQuestionStep(parts, field.replace('compliance_', '')),
      );
      new Set(steps.filter(Boolean)).forEach(openPanel);
    },
    [queryClient, proposal_uuid, openPanel],
  );

  // A save that never reached the API says so in words, not as the
  // browser's "Failed to fetch"; any other error is shown as it came.
  const reportError = useCallback(
    (error: unknown, fallback: string) => {
      const unsent = unsentChangesMessage(error);
      if (unsent) showError(unsent);
      else showErrorResponse(error, fallback);
    },
    [showError, showErrorResponse],
  );

  // Project details the backend refused, on their fields, in a card opened
  // to show them. Nothing else of the save was sent.
  const reportDetailErrors = useCallback(
    (errors: Record<string, string>) => {
      formRef.current?.mutators.touchFields(Object.keys(errors));
      if (!isLeft.current) openPanel('step-project');
      showError(
        `${translate('The project details were not saved.')} ${Object.values(errors).join(' ')}`,
      );
    },
    [openPanel, showError],
  );

  // Answers the backend refused, on the fields it named: the cards holding
  // them open to show them. A refusal naming none is shown as it came.
  const reportComplianceRefusal = useCallback(
    (saved: AttachedDocuments) => {
      // Only a field on screen can show its error: an answer to a question
      // its dependencies hide is still sent, and refused, with nothing to mark.
      const onScreen = formRef.current?.getRegisteredFields() ?? [];
      const refused = Object.keys(saved.complianceFieldErrors ?? {}).filter(
        (name) => onScreen.includes(name),
      );
      if (refused.length) {
        openAnswers(refused);
        showError(
          translate(
            'The answers to the application form were not saved. Correct the answers marked as invalid.',
          ),
        );
      } else {
        reportError(
          saved.complianceError,
          translate('The answers to the application form were not saved'),
        );
      }
    },
    [openAnswers, showError, reportError],
  );

  const { mutate: saveAsDraft, isPending: isSaving } = useMutation({
    mutationFn: async (formValues: any) => {
      // What the last save refused is judged again by this one.
      formRef.current?.mutators.setSubmitErrors(undefined);
      setRefusedDocuments([]);
      setRefusedSubmit([]);
      try {
        // A phone number the backend would refuse is left as it was saved,
        // so the rest of the draft is saved; its field says it was not.
        const sent = withoutRefusedPhoneNumbers(
          formValues,
          formRef.current?.getState().initialValues || {},
          checklistData?.questions,
        );
        const saved = await saveEditableParts(sent);
        const refusedCount = await settleAttached(
          savedPart(sent, saved),
          saved,
          !saved.complianceError,
        );
        if (saved.complianceError) {
          if (saved.complianceFieldErrors) {
            formRef.current?.mutators.setSubmitErrors(
              saved.complianceFieldErrors,
              formValues,
            );
          }
          reportComplianceRefusal(saved);
          return;
        }
        // The refusal's notice says the rest was saved.
        if (refusedCount) return;
        // Saved in part: a plain success would hide that the numbers typed
        // were not saved.
        const leftOut = phoneNumbersLeftOut(
          formValues,
          sent,
          checklistData?.questions,
        );
        if (leftOut.length) {
          showRedirectMessage(
            usesCallVocabulary()
              ? translate('Proposal saved, except:')
              : translate('Access request saved, except:'),
            leftOut.length === 1
              ? translate('{questions} (not a valid number).', {
                  questions: leftOut[0],
                })
              : translate('{questions} (not valid numbers).', {
                  questions: leftOut.join('; '),
                }),
          );
          return;
        }
        showSuccess(
          usesCallVocabulary()
            ? translate('Proposal updated successfully')
            : translate('Access request updated successfully'),
        );
      } catch (error) {
        const detailErrors = detailFieldErrors(error);
        if (detailErrors) {
          formRef.current?.mutators.setSubmitErrors(detailErrors, formValues);
          reportDetailErrors(detailErrors);
          return;
        }
        reportError(error, translate('Something went wrong'));
      }
    },
  });

  const submitForm = useCallback(
    async (formValues: any) => {
      try {
        await confirm(
          translate('Confirmation'),
          changesRequested
            ? actingForApplicant
              ? `${translate(
                  'Submit the changes? Every open request for changes is answered, the parts unlocked are locked again and the proposal goes back to its evaluators.',
                )} ${applicantChangeNote()}`
              : translate(
                  'Submit the changes? Every open request for changes is answered, the parts unlocked are locked again and the proposal goes back to its evaluators.',
                )
            : usesCallVocabulary()
              ? translate('Are you sure you want to submit the proposal?')
              : translate(
                  'Are you sure you want to submit the access request?',
                ),
        );
      } catch {
        // Reported as a failed submit, not a successful one, so the form still
        // counts its changes as unsaved and warns before leaving the page.
        // Nothing renders the value; it only marks the submit as failed.
        // The answers the last save refused are refused still: the submit
        // cleared them as it started, so they are given back.
        return { ...refusedBeforeSubmit.current, [FORM_ERROR]: 'cancelled' };
      }
      setRefusedDocuments([]);
      setRefusedSubmit([]);
      // The files this submit attached, until the form lets go of them.
      let unsettled: File[] | undefined;
      try {
        const attached = await saveEditableParts(formValues);
        unsettled = attached.uploaded;
        if (attached.complianceError) {
          unsettled = undefined;
          await settleAttached(savedPart(formValues, attached), attached);
          reportComplianceRefusal(attached);
          return {
            ...attached.complianceFieldErrors,
            [FORM_ERROR]: 'compliance',
          };
        }
        // A file refused for anything but being a copy of a document the
        // proposal already holds keeps the applicant on the page: what was
        // saved leaves the form as after a draft save, that file stays
        // pending for them to remove or replace, and the proposal is not
        // submitted. Copies alone hold nothing back.
        if (attached.refused.length) {
          unsettled = undefined;
          if (await settleAttached(formValues, attached)) {
            return { [FORM_ERROR]: 'documents' };
          }
        }
        if (changesRequested) {
          await proposalProposalsSubmitChanges({
            path: { uuid: proposal_uuid },
          });
          showSuccess(translate('Changes submitted successfully'));
        } else {
          await proposalProposalsSubmit({ path: { uuid: proposal_uuid } });
          showSuccess(
            usesCallVocabulary()
              ? translate('Proposal submitted successfully')
              : translate('Access request submitted successfully'),
          );
        }
        // Leave the edit page rather than mutating it in place: on submit the
        // proposal flips out of 'draft', which would swap the form for the
        // read-only view and pop the stepper in above — a jarring live update.
        // Send the applicant to their proposals list instead.
        router.stateService.go(requestListState());
      } catch (error) {
        // Refused after its files were attached: they leave the form once the
        // proposal lists them, or the next submit would attach them again and
        // be refused for the copies.
        if (unsettled?.length) {
          await Promise.resolve(refetch?.()).catch(() => undefined);
          releaseUploaded(unsettled);
        }
        // Required questions the form did not count as unanswered (one added
        // to the checklist since the page loaded, say): each is marked on its
        // field, and the verdict reloaded so the list under Submit has them.
        const unanswered = isRefusal(error)
          ? unansweredQuestionErrors(
              getErrorBody(error),
              translate('Answer this question to submit.'),
            )
          : undefined;
        if (unanswered) {
          openAnswers(Object.keys(unanswered));
          // Again once re-read, for a question added since the page loaded.
          queryClient
            .invalidateQueries({
              queryKey: ['ProposalChecklist', proposal_uuid],
            })
            .then(() => openAnswers(Object.keys(unanswered)));
          invalidateProposalCanSubmit(queryClient, proposal_uuid);
          showError(
            [
              translate(
                'Not submitted: answer the questions of the application form marked as required.',
              ),
              ...submitRefusals(getErrorBody(error)),
            ].join(' '),
          );
          return { ...unanswered, [FORM_ERROR]: 'compliance' };
        }
        // A supporting document, or a file of the application form, over its
        // page limit, set or lowered since it was uploaded. Each message
        // names the file, so it reads without a status or field name before
        // it.
        const refusals = isRefusal(error)
          ? submitRefusals(getErrorBody(error))
          : [];
        if (refusals.length) {
          showError(
            translate('Not submitted: {reasons}', {
              reasons: refusals.join(' '),
            }),
          );
          setRefusedSubmit(refusals);
          reloadCall();
          return { [FORM_ERROR]: 'compliance' };
        }
        const detailErrors = detailFieldErrors(error);
        if (detailErrors) {
          reportDetailErrors(detailErrors);
          return { ...detailErrors, [FORM_ERROR]: 'details' };
        }
        reportError(error, translate('Something went wrong'));
        return { [FORM_ERROR]: error };
      }
    },
    [
      proposal_uuid,
      changesRequested,
      actingForApplicant,
      saveEditableParts,
      settleAttached,
      refetch,
      reloadCall,
      reportComplianceRefusal,
      reportDetailErrors,
      router,
      queryClient,
      openAnswers,
      showError,
      reportError,
      showSuccess,
    ],
  );

  return (
    <Form
      onSubmit={submitForm}
      mutators={FORM_MUTATORS}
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
            return step.requiredFields.every((fieldName) =>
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
