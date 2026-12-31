import { FC, ReactNode, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal, PublicCall } from 'waldur-js-client';
import { AccordionCard } from 'waldur-ui';

import {
  asksForDuration,
  getFieldStates,
  getMinimumDocuments,
  getTrackedFields,
  isProposalFieldFilled,
} from '../configuration/projectDetailsFields';
import { fieldPart, isPartEditable } from '../draft/changeRequests';

import { RefusedDocument } from './DocumentsUpload';
import { ProjectDetailsFields } from './ProjectDetailsFields';
import { ResubmissionField } from './ResubmissionField';
import { StepHeaderContent } from './StepHeaderContent';
import { UploadDocumentationFiles } from './UploadDocumentationFiles';

interface ProjectDetailsCardProps {
  id?: string;
  /** The proposal being edited; without one, every field can be tried. */
  proposal?: Proposal;
  call?: Partial<
    Pick<PublicCall, 'proposal_field_config' | 'allowed_duration_months'>
  >;
  /** Whether the deployment asks for science domains (see getFieldStates). */
  scienceDomainsEnabled: boolean;
  /** The form's values. */
  values?: Record<string, unknown>;
  /** Whether the viewer is on the team, and so reads about their own project. */
  isOwnProject?: boolean;
  isCompleted: boolean;
  isRequired?: boolean;
  isOpen?: boolean;
  onToggle?(isOpen: boolean): void;
  /** Starts the fields' ids, where the page may hold others of the same name. */
  idPrefix?: string;
  /** What follows a field: the reviewers' comments on it. */
  renderAfter?(field: string): ReactNode;
  /** Documents the server refused on the last save. */
  refusedDocuments?: RefusedDocument[];
  /** Asked before an attached document is removed (see
   * UploadDocumentationFiles). */
  confirmRemoval?(what: string): Promise<boolean>;
  /** Reloads the proposal, after what is saved apart from the form. */
  refetch?(): void;
}

/**
 * The application's Project details, to fill in: the fields the call asks for
 * inside the proposal's form, and how many of them are filled.
 */
export const ProjectDetailsCard: FC<ProjectDetailsCardProps> = ({
  id,
  proposal,
  call,
  scienceDomainsEnabled,
  values,
  isOwnProject = true,
  isCompleted,
  isRequired,
  isOpen,
  onToggle,
  idPrefix,
  renderAfter,
  refusedDocuments,
  confirmRemoval,
  refetch,
}) => {
  const config = call?.proposal_field_config;
  // Only the fields this call actually asks for are counted, so the step can
  // reach its own total. A field the call hides is neither rendered nor tracked.
  const fieldStates = useMemo(
    () => getFieldStates(config, scienceDomainsEnabled),
    [config, scienceDomainsEnabled],
  );
  const asksDuration = asksForDuration(call);
  const trackedFields = useMemo(
    () => getTrackedFields(fieldStates, asksDuration),
    [fieldStates, asksDuration],
  );
  const minimumDocuments = getMinimumDocuments(config);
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
  // Once submitted, a field is edited only while a request for changes
  // unlocks it.
  const isLocked = (name: string) =>
    Boolean(proposal) && !isPartEditable(proposal, fieldPart(name));

  return (
    <AccordionCard
      title={translate('Project details')}
      subtitle={
        isOwnProject
          ? translate('Basic information about your research project.')
          : translate('Basic information about the research project.')
      }
      id={id}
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
      {proposal && <ResubmissionField proposal={proposal} refetch={refetch} />}
      <ProjectDetailsFields
        idPrefix={idPrefix}
        call={call}
        states={fieldStates}
        isLocked={isLocked}
        renderAfter={renderAfter}
        renderDocuments={
          !proposal
            ? undefined
            : isPartEditable(proposal, 'documents')
              ? (input) => (
                  <UploadDocumentationFiles
                    input={input}
                    proposal={proposal}
                    confirmRemoval={confirmRemoval}
                    refetch={refetch}
                    refused={refusedDocuments}
                    formats={config?.supporting_documentation_types}
                    minimum={minimumDocuments}
                    maxPdfPages={config?.supporting_documents_max_pdf_pages}
                  />
                )
              : null
        }
      />
    </AccordionCard>
  );
};
