import { useMemo } from 'react';

import {
  ProjectDetailsFields,
  StepHeaderContent,
  UploadDocumentationFiles,
} from 'waldur-proposals';
import { AccordionCard } from 'waldur-ui';
import { StepComponentProps } from 'waldur-wizard';

import { translate } from '@/i18n';
import { isOnProposalTeam } from '@/proposals/team/teamRules';
import { ProposalReview } from '@/proposals/types';
import { useUser } from '@/workspace/hooks';

import { useConfirmApplicantChange } from '../actingForApplicant';
import { fieldPart, isPartEditable } from '../changeRequests';
import { FieldReviewComments } from '../create-review/FieldReviewComments';

import {
  asksForDuration,
  getFieldStates,
  getMinimumDocuments,
  getTrackedFields,
  isProposalFieldFilled,
} from './proposalFields';
import { ResubmissionField } from './ResubmissionField';

/** The reviewers' comment on each field. */
const COMMENT_FIELDS: Record<string, string> = {
  name: 'comment_project_title',
  project_summary: 'comment_project_summary',
  description: 'comment_project_description',
  supporting_documentation: 'comment_project_supporting_documentation',
};

export const ProjectDetailsStep = (props: StepComponentProps) => {
  const reviews: ProposalReview[] = props.params?.reviews;
  const proposal = props.params?.proposal;
  const user = useUser();
  const confirmChange = useConfirmApplicantChange(proposal);
  // Once submitted, a field is edited only while a request for changes
  // unlocks it.
  const locked = (name: string) => !isPartEditable(proposal, fieldPart(name));
  const values = props.params?.values;
  const call = props.params?.call;
  const isCompleted = props.params?.isCompleted;
  const isRequired = props.params?.isRequired;
  const isOpen = props.params?.isOpen;
  const onToggle = props.params?.onToggle;

  // Only the fields this call actually asks for are counted, so the step can
  // reach its own total. A field the call hides is neither rendered nor tracked.

  const fieldStates = useMemo(
    () => getFieldStates(call?.proposal_field_config),
    [call],
  );
  const asksDuration = asksForDuration(call);
  const trackedFields = useMemo(
    () => getTrackedFields(fieldStates, asksDuration),
    [fieldStates, asksDuration],
  );
  const minimumDocuments = getMinimumDocuments(call?.proposal_field_config);
  const storedDocuments = proposal?.supporting_documentation;
  const filledFieldsCount = useMemo(
    () =>
      trackedFields.filter((fieldName) =>
        isProposalFieldFilled(
          fieldName,
          values,
          { supporting_documentation: storedDocuments },
          minimumDocuments,
        ),
      ).length,
    [values, trackedFields, storedDocuments, minimumDocuments],
  );

  return (
    <AccordionCard
      title={translate('Project details')}
      subtitle={
        isOnProposalTeam(user, proposal)
          ? translate('Basic information about your research project.')
          : translate('Basic information about the research project.')
      }
      id={props.id}
      isOpen={isOpen}
      onToggle={onToggle}
      actions={
        <StepHeaderContent
          isCompleted={isCompleted}
          isRequired={isRequired}
          metadata={translate('{filled}/{total} fields filled', {
            filled: filledFieldsCount,
            total: trackedFields.length,
          })}
        />
      }
    >
      {proposal && (
        <ResubmissionField
          proposal={proposal}
          refetch={props.params?.refetch}
        />
      )}
      <ProjectDetailsFields
        call={call}
        states={fieldStates}
        isLocked={locked}
        renderAfter={(field) => (
          <FieldReviewComments
            reviews={reviews}
            fieldName={COMMENT_FIELDS[field]}
          />
        )}
        renderDocuments={
          isPartEditable(proposal, 'documents')
            ? (input) => (
                <UploadDocumentationFiles
                  input={input}
                  proposal={proposal}
                  confirmRemoval={confirmChange}
                  refetch={props.params.refetch}
                  refused={props.params.refusedDocuments}
                  formats={
                    call?.proposal_field_config?.supporting_documentation_types
                  }
                  minimum={minimumDocuments}
                  maxPdfPages={
                    call?.proposal_field_config
                      ?.supporting_documents_max_pdf_pages
                  }
                />
              )
            : null
        }
      />
    </AccordionCard>
  );
};
