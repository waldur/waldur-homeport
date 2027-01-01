/**
 * Saving a proposal draft: what each part sends, and what the backend
 * refused of it.
 */
import { Mutator } from 'final-form';
import arrayMutators from 'final-form-arrays';
import { formDataOptions } from 'waldur-api-client';
import { getErrorBody, getFieldErrorMessages } from 'waldur-auth-core';
import {
  proposalProposalsAttachDocument,
  proposalProposalsSubmitAnswers,
} from 'waldur-js-client';

import { type RefusedDocument } from '../applicationForm/DocumentsUpload';
import { toScienceFieldsBody } from '../applicationForm/scienceFields';
import { isFieldVisible } from '../configuration/projectDetailsFields';
import {
  clearedFillIns,
  extractComplianceAnswers,
  getMissingComplianceAnswers,
} from '../stepForm/answers';

import {
  complianceErrorsByField,
  hasRequiredComplianceQuestion,
} from './formAnswers';

// Check if compliance checklist is complete based on current form values:
// every required question answered, and no answer refused (`errors`, see
// answerErrors).
export const isComplianceComplete = (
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

const TEXT_FIELDS = ['name', 'description', 'project_summary'];

// The form drops a text once it is emptied: it is sent as empty, or the
// backend would keep the old one. Not one the proposal was read without: the
// form never showed it.
//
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
export const toProjectDetailsBody = (
  formValues: any,
  fieldStates: Parameters<typeof isFieldVisible>[0],
  proposal: object | undefined,
) => {
  const { contact_emails, ...rest } = formValues;
  const sendsContactEmails =
    isFieldVisible(fieldStates, 'contact_emails') &&
    (Boolean(proposal && 'contact_emails' in proposal) ||
      contact_emails !== undefined);
  const emptied = TEXT_FIELDS.filter(
    (field) => formValues[field] === undefined && proposal && field in proposal,
  );
  return {
    ...rest,
    ...Object.fromEntries(emptied.map((field) => [field, ''])),
    ...(sendsContactEmails ? { contact_emails: contact_emails ?? '' } : {}),
    science_fields: toScienceFieldsBody(formValues.science_fields),
  };
};

export interface AttachedDocuments {
  uploaded: File[];
  refused: { file: File; error: unknown }[];
  /** Why the compliance answers were refused, when they were. */
  complianceError?: unknown;
  /** The refusal per field, when the backend named the answers it refused. */
  complianceFieldErrors?: Record<string, string[]>;
}

export const NOTHING_ATTACHED: AttachedDocuments = {
  uploaded: [],
  refused: [],
};

/** A file the backend would not take: a duplicate, a wrong type. */
export const isRefusal = (error: any) => error?.status === 400;

// Project details fields whose refusal the backend words for the field
// itself: it is shown under the field, as well as in the notice.
const DETAIL_FIELDS_WITH_OWN_ERRORS = ['contact_emails'];

/** The refused Project details fields, each with why, or nothing. */
export const detailFieldErrors = (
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

export const describeRefusedDocument = ({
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
export const attachDocuments = async (
  proposal_uuid: string,
  supporting_documentation: Record<string, File> | File[] | undefined,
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

export const submitComplianceAnswers = async (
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
export const MIRRORED_FIELDS = ['resources', 'resources_init', 'users'];
// The science fields and a checklist's repeating groups are field arrays.
// Save as draft is not the form's submit, so it marks the answers the backend
// refused through a mutator, as a refused submit would: each shows its error
// until it is edited (dirtySinceLastSubmit).
export const DRAFT_FORM_MUTATORS: Record<string, Mutator> = {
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
export const isSavedByDraft = (field: string) =>
  !MIRRORED_FIELDS.some(
    (name) =>
      field === name ||
      field.startsWith(`${name}.`) ||
      field.startsWith(`${name}[`),
  );
