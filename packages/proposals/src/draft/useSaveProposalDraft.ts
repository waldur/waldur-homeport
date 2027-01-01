import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isEqual, pick } from 'es-toolkit/compat';
import { FORM_ERROR } from 'final-form';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorBody, getFieldErrorMessages } from 'waldur-auth-core';
import { translate } from 'waldur-i18n-runtime';
import {
  Proposal,
  proposalProposalsSubmit,
  proposalProposalsSubmitChanges,
  proposalProposalsUpdateProjectDetails,
} from 'waldur-js-client';
import { useNotify } from 'waldur-notifications';

import {
  getComplianceParts,
  getQuestionStep,
} from '../applicationForm/complianceCards';
import { duplicatesOfAttached } from '../applicationForm/documentDuplicates';
import { type RefusedDocument } from '../applicationForm/DocumentsUpload';
import { getFieldStates } from '../configuration/projectDetailsFields';
import { documentDisplayName } from '../files';
import { answerErrors } from '../stepForm/answers';

import { afterFailure, AUTOSAVE_IDLE, AutosaveState } from './Autosave';
import { anyFieldUnlocked, isPartEditable } from './changeRequests';
import { DETAIL_FIELDS } from './detailFields';
import {
  fieldsSaveRefuses,
  phoneNumbersLeftOut,
  proposalChecklistKey,
  submitRefusals,
  unansweredQuestionErrors,
  unsentChangesMessage,
  withoutRefusedPhoneNumbers,
} from './formAnswers';
import {
  attachDocuments,
  AttachedDocuments,
  describeRefusedDocument,
  detailFieldErrors,
  isRefusal,
  MIRRORED_FIELDS,
  NOTHING_ATTACHED,
  submitComplianceAnswers,
  toProjectDetailsBody,
} from './saveDraft';
import { invalidateProposalCanSubmit } from './useProposalCanSubmit';
import { useProposalDraft } from './useProposalDraft';
import { useVersionedSave } from './useVersionedSave';

/** A failure that says nothing about what was sent: no connection, a server
 * down or overloaded. Trying again may help. */
const isPassingFailure = (error: any) => {
  const status = error?.status ?? error?.response?.status;
  return !status || status >= 500 || [408, 425, 429].includes(status);
};

interface SaveProposalDraftOptions {
  proposal: Proposal;
  draft: Pick<
    ReturnType<typeof useProposalDraft>,
    'checklistData' | 'changeRequests' | 'changesRequested' | 'initialValues'
  >;
  /** What the call asks for, from `getFieldStates`. */
  fieldStates: ReturnType<typeof getFieldStates>;
  /** Reloads the proposal once it is saved. */
  refetch?: () => unknown;
  /** Opens the card with this id, to show an error in it. */
  openPanel: (id: string) => void;
  /** Asks before submitting; rejects when the applicant cancels. */
  confirmSubmit: () => Promise<unknown>;
  /** Called once submitted, to leave the form. */
  onSubmitted: () => void;
  /** Whether notices say "proposal", or "access request". */
  callVocabulary: boolean;
  /**
   * Saves only what changed, and never over what someone else saved meanwhile
   * (`useVersionedSave`); `autosave` then saves it without being asked. The
   * proposal is read under the query key `['Proposal', uuid]`.
   */
  versioned?: boolean;
}

/**
 * Saving and submitting the draft `useProposalDraft` loaded: what was refused
 * is reported and marked on its field, and what was saved becomes the form's
 * starting point.
 *
 * What the form around it must do:
 * - pass `submitForm` as its onSubmit, with `DRAFT_FORM_MUTATORS` and
 *   `keepDirtyOnReinitialize`, or a refetch drops what is not saved yet;
 * - set `formRef` as it renders;
 * - set `refusedBeforeSubmit` before each handleSubmit, to the answers the
 *   server refused last, or cancelling the confirmation loses their marks;
 * - hold back `saveAsDraft` and Submit while the draft is `uploading`, and
 *   `saveAsDraft` also while `hasValueSaveRefuses`: neither checks for itself;
 * - keep the project details in the card `step-project`, opened to show the
 *   fields refused;
 * - read the call under the query key `['ProposalCall', call_uuid]`, reloaded
 *   when a limit of the call refuses a file.
 */
export const useSaveProposalDraft = ({
  proposal,
  draft: { checklistData, changeRequests, changesRequested, initialValues },
  fieldStates,
  refetch,
  openPanel,
  confirmSubmit,
  onSubmitted,
  callVocabulary,
  versioned = false,
}: SaveProposalDraftOptions) => {
  const { showError, showErrorResponse, showRedirectMessage, showSuccess } =
    useNotify();
  const queryClient = useQueryClient();
  const proposal_uuid = proposal.uuid;

  // Store form reference for updating fields after save
  const formRef = useRef<any>(null);
  // The server's refusals standing when Submit was pressed: a submit clears
  // them as it starts, and one cancelled at its confirmation keeps them.
  const refusedBeforeSubmit = useRef<Record<string, unknown>>({});

  const {
    conflicts,
    collect,
    send,
    hasConflicts,
    keepMine,
    takeTheirs,
    keptVersions,
  } = useVersionedSave({
    enabled: versioned,
    proposal,
    draft: { initialValues, checklistData },
    fieldStates,
    formRef,
  });
  // One save at a time: the next one starts from what this one saved.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = useCallback(<T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(task);
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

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
    if (versioned) {
      // Its starting values are the saved ones already.
      releaseUploaded(uploaded);
      return;
    }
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
      if (versioned) {
        return inTurn(async () => {
          const outcome = await send({ withSuggestions: true });
          if (outcome.detailsError) throw outcome.detailsError;
          const attached = isPartEditable(proposal, 'documents')
            ? await attachDocuments(
                proposal_uuid,
                // As they are now: a save before this one attached some.
                formRef.current?.getState().values.supporting_documentation,
              )
            : NOTHING_ATTACHED;
          return {
            ...attached,
            complianceError: outcome.answersError,
            complianceFieldErrors: outcome.answerErrors,
          };
        });
      }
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
      versioned,
      inTurn,
      send,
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

    [queryClient, proposal_uuid, refetch, versioned],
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

  const reportConflicts = useCallback(
    () =>
      showError(
        translate(
          'Not everything was saved: someone else changed the same field. Choose which version to keep at the top of the form.',
        ),
      ),
    [showError],
  );

  const { mutate: saveAsDraft, isPending: isSaving } = useMutation({
    mutationFn: async (formValues: any) => {
      // What the last save refused is judged again by this one.
      setAutosaveState(AUTOSAVE_IDLE);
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
        if (hasConflicts()) {
          reportConflicts();
          return;
        }
        // Saved in part: a plain success would hide that the numbers typed
        // were not saved.
        const leftOut = phoneNumbersLeftOut(
          formValues,
          sent,
          checklistData?.questions,
        );
        if (leftOut.length) {
          showRedirectMessage(
            callVocabulary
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
          callVocabulary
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
        await confirmSubmit();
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
        // Submitting would send the version the applicant did not pick.
        if (hasConflicts()) {
          unsettled = undefined;
          if (!attached.refused.length) {
            await settleAttached(formValues, attached);
          }
          reportConflicts();
          return { [FORM_ERROR]: 'conflict' };
        }
        if (changesRequested) {
          await proposalProposalsSubmitChanges({
            path: { uuid: proposal_uuid },
          });
          showSuccess(translate('Changes submitted successfully'));
        } else {
          await proposalProposalsSubmit({ path: { uuid: proposal_uuid } });
          showSuccess(
            callVocabulary
              ? translate('Proposal submitted successfully')
              : translate('Access request submitted successfully'),
          );
        }
        onSubmitted();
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
      callVocabulary,
      confirmSubmit,
      onSubmitted,
      saveEditableParts,
      settleAttached,
      refetch,
      reloadCall,
      reportComplianceRefusal,
      reportDetailErrors,
      hasConflicts,
      reportConflicts,
      queryClient,
      openAnswers,
      showError,
      reportError,
      showSuccess,
    ],
  );

  // Values the server refused, by field: not sent again until edited.
  const [refusedValues, setRefusedValues] = useState<Record<string, unknown>>(
    {},
  );
  const [autosaveState, setAutosaveState] =
    useState<AutosaveState>(AUTOSAVE_IDLE);

  /** The fields saving automatically leaves out as they are now. */
  const isInvalid = (field: string, values: any, refused: string[]) =>
    refused.includes(field) ||
    (field === 'name' && !String(values.name ?? '').trim()) ||
    (field in refusedValues && isEqual(refusedValues[field], values[field]));

  // The form's values as saving automatically sends them, and what of them.
  const autosaveChanges = (values: any) => {
    const form = formRef.current;
    const refused = form
      ? fieldsSaveRefuses(form, checklistData?.questions)
      : [];
    const isHeldBack = (field: string) => isInvalid(field, values, refused);
    const sent = form
      ? withoutRefusedPhoneNumbers(
          values,
          form.getState().initialValues || {},
          checklistData?.questions,
        )
      : values;
    return {
      isHeldBack,
      fields: collect({ isHeldBack }).fields,
      files: Object.values(values.supporting_documentation || {}).length,
      invalid:
        sent !== values || collect().fields.some((field) => isHeldBack(field)),
    };
  };

  const markRefused = (
    errors: Record<string, string | string[]>,
    values: any,
  ) => {
    const form = formRef.current;
    if (!form) return;
    const { submitErrors, dirtyFieldsSinceLastSubmit } = form.getState();
    form.mutators.setSubmitErrors(
      {
        ...answerErrors(undefined, submitErrors, dirtyFieldsSinceLastSubmit),
        ...errors,
      },
      values,
    );
    form.mutators.touchFields(Object.keys(errors));
  };

  /** Saves what changed, saying nothing but in `autosaveState`. */
  const autosave = () =>
    inTurn(async () => {
      const form = formRef.current;
      if (!form || isLeft.current) return;
      const { values } = form.getState();
      const { isHeldBack, fields, files } = autosaveChanges(values);
      if (!fields.length && !files) return;
      setAutosaveState((state) => ({ ...state, saving: true }));
      try {
        const outcome = await send({ isHeldBack });
        const { detailsError, answersError } = outcome;
        const passing = [detailsError, answersError].find(
          (error) => error && isPassingFailure(error),
        );
        if (passing) throw passing;
        if (detailsError || answersError) {
          const detailErrors = Object.fromEntries(
            DETAIL_FIELDS.map((field) => [
              field,
              getFieldErrorMessages(detailsError, field).join(' '),
            ]).filter(([, message]) => message),
          );
          const named = { ...detailErrors, ...outcome.answerErrors };
          if (Object.keys(named).length) markRefused(named, values);
          // A refusal that names no field is of all that was sent.
          const unnamedDetails =
            detailsError && !Object.keys(detailErrors).length;
          const unnamedAnswers = answersError && !outcome.answerErrors;
          const unnamed = outcome.failed.filter((field) =>
            field.startsWith('compliance_') ? unnamedAnswers : unnamedDetails,
          );
          setRefusedValues((refused) => ({
            ...refused,
            ...pick(values, [...Object.keys(named), ...unnamed]),
          }));
          const reason = unnamedDetails ? detailsError : answersError;
          setAutosaveState({
            ...AUTOSAVE_IDLE,
            refusal: unnamed.length
              ? getErrorBody(reason)?.detail ||
                translate('the server refused the changes.')
              : undefined,
          });
          // Submitted or closed meanwhile, perhaps: shown as it is now.
          if (unnamed.length) await refetch?.();
          return;
        }
        if (files && isPartEditable(proposal, 'documents')) {
          setRefusedDocuments([]);
          const attached = await attachDocuments(
            proposal_uuid,
            form.getState().values.supporting_documentation,
          );
          await settleAttached(values, attached, true);
        } else {
          // What a co-author saved shows too, and whether it can be submitted.
          refetch?.();
          queryClient.invalidateQueries({
            queryKey: proposalChecklistKey(proposal_uuid),
          });
          invalidateProposalCanSubmit(queryClient, proposal_uuid);
        }
        setAutosaveState(AUTOSAVE_IDLE);
      } catch {
        setAutosaveState((state) => afterFailure(state.failures));
      }
    });

  return {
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
    keptVersions: versioned ? keptVersions : undefined,
    autosave,
    autosaveChanges,
    autosaveState,
  };
};
