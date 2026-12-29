import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { formDataOptions } from 'waldur-api-client';
import {
  Proposal,
  proposalProposalsChecklistRetrieve,
  proposalProposalsUploadAnswerFile,
} from 'waldur-js-client';
import { usePendingUploads } from 'waldur-projects';

import { getComplianceParts } from '../applicationForm/complianceCards';
import { toScienceFieldRows } from '../applicationForm/scienceFields';
import { toAnswerFileUploader } from '../stepForm/answerFileUploader';
import { withAutofillValues } from '../stepForm/answers';

import { getOpenChangeRequests, isPartEditable } from './changeRequests';
import { proposalChecklistKey } from './formAnswers';

/**
 * A proposal as its applicant edits it: the application form with its
 * answers, the values the form starts from, the parts open for editing, and
 * the upload of file answers. Saving it is `useSaveProposalDraft`.
 */
export const useProposalDraft = (
  proposal: Proposal,
  /** Whether the viewer changes the proposal on the applicant's behalf. */
  actingForApplicant = false,
) => {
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
    staleTime: 60 * 1000,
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

  // A form with sections has a card per section in place of the single
  // compliance step.
  const complianceParts = useMemo(
    () => getComplianceParts(checklistData?.questions),
    [checklistData],
  );

  // Changes asked of a submitted proposal reopen only the parts they unlock.
  const changeRequests = useMemo(
    () => getOpenChangeRequests(proposal),
    [proposal],
  );
  const changesRequested = changeRequests.length > 0;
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

  return {
    checklistData,
    initialValues,
    complianceParts,
    changeRequests,
    changesRequested,
    uploadAnswerFile,
    uploading,
  };
};
