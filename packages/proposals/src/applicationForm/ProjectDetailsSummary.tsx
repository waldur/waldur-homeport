import { useQuery } from '@tanstack/react-query';
import { FC, ReactNode, useMemo } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { renderFieldOrDash } from 'waldur-table';
import {
  AccordionCard,
  Badge,
  formatListValue,
  PropertyItem,
  PropertyList,
} from 'waldur-ui';

import { callFieldConfigQuery } from '../configuration/callFieldLabels';
import {
  getFieldStates,
  shouldRenderField,
} from '../configuration/projectDetailsFields';
import { getFieldLabel } from '../configuration/proposalFieldCopy';
import { splitEmailList } from '../emailList';
import { ScienceFieldsRow } from '../facts/ProposalFactRows';

import { DocumentationFiles } from './DocumentationFiles';
import { earlierProposalLabel } from './earlierProposal';
import { sectionOpenProps, useSectionOpenState } from './sectionOpen';

/** A field reviewers comment on, by its comment's name in a review. */
export interface CommentedField {
  commentField: string;
  label: string;
}

/** What a frontend adds to a field: reviewers' comments, a button for one. */
export interface FieldReviewParts {
  /** Shown under the value; nothing when there is no comment. */
  comments?: ReactNode;
  actions?: ReactNode;
}

interface ProjectDetailsSummaryProps {
  proposal: Proposal;
  /** The reader is on the applicant's side of the proposal. */
  onTeam?: boolean;
  /** The deployment's project.science_domain feature. */
  scienceDomainsEnabled: boolean;
  reviewParts?(field: CommentedField): FieldReviewParts;
  /** Buttons that change what the call team decides, where the reader may. */
  panelAction?: ReactNode;
  resubmissionAction?: ReactNode;
  trackAction?: ReactNode;
}

/** The project details of a proposal, as text: nobody types here. */
export const ProjectDetailsSummary: FC<ProjectDetailsSummaryProps> = ({
  proposal,
  onTeam = false,
  scienceDomainsEnabled,
  reviewParts,
  panelAction,
  resubmissionAction,
  trackAction,
}) => {
  const openState = useSectionOpenState();
  // Which fields this call asked for, and what it calls them.
  const { data: call } = useQuery(callFieldConfigQuery(proposal.call_uuid));
  const labels = call?.proposal_field_config?.labels;
  const fieldStates = useMemo(
    () => getFieldStates(call?.proposal_field_config, scienceDomainsEnabled),
    [call, scienceDomainsEnabled],
  );

  const commentedRow = (
    label: string,
    commentField: string,
    tooltip: string,
    value: ReactNode,
  ) => {
    const { comments, actions } = reviewParts?.({ commentField, label }) ?? {};
    return (
      <PropertyItem
        label={label}
        tooltip={tooltip}
        // Keeps the line breaks the applicant typed.
        valueClass="whitespace-pre-line"
        value={
          comments ? (
            <>
              {renderFieldOrDash(value)}
              {comments}
            </>
          ) : (
            value
          )
        }
        actions={actions}
      />
    );
  };

  return (
    <AccordionCard
      id="step-project"
      title={translate('Project details')}
      subtitle={
        onTeam
          ? translate('Basic information about your research project.')
          : translate('Basic information about the research project.')
      }
      {...sectionOpenProps(openState, 'step-project', false)}
    >
      {/* Laid out as the application form's answers below it. Top-aligned:
          a summary or description runs to several lines. */}
      <PropertyList alignTop>
        {commentedRow(
          getFieldLabel('name', labels),
          'comment_project_title',
          translate(
            'Short title for the project, which explains the project goal as much as possible.',
          ),
          proposal.name,
        )}

        {shouldRenderField(
          fieldStates,
          'project_summary',
          proposal.project_summary,
        ) &&
          commentedRow(
            getFieldLabel('project_summary', labels),
            'comment_project_summary',
            translate('Brief description of the project.'),
            proposal.project_summary,
          )}

        {shouldRenderField(fieldStates, 'description', proposal.description) &&
          commentedRow(
            getFieldLabel('description', labels),
            'comment_project_description',
            translate(
              'Explanation of the scientific case of the project for which the resources are intended to be used.',
            ),
            proposal.description,
          )}

        {shouldRenderField(
          fieldStates,
          'science_fields',
          proposal.science_fields,
        ) && <ScienceFieldsRow proposal={proposal} labels={labels} />}

        {(proposal.panel_name || panelAction) && (
          <PropertyItem
            label={getFieldLabel('panel', labels)}
            value={proposal.panel_name}
            tooltip={translate(
              "The call's panel evaluating the proposal, by its research domain. Not shown to the applicant team.",
            )}
            actions={panelAction}
          />
        )}

        {proposal.resubmission_of && (
          <PropertyItem
            label={translate('Resubmission of')}
            value={
              <span className="flex flex-wrap items-center gap-2">
                {earlierProposalLabel(proposal.resubmission_of)}
                {proposal.resubmission_confirmed_at ? (
                  <Badge variant="success" shape="pill" tone="outline">
                    {translate('Confirmed')}
                  </Badge>
                ) : (
                  <Badge variant="warning" shape="pill" tone="outline">
                    {translate('Not confirmed yet')}
                  </Badge>
                )}
              </span>
            }
            tooltip={translate(
              'The earlier proposal the applicant says this one resubmits. The evaluators read its report once the call team confirms it, but not which proposal it is.',
            )}
            actions={resubmissionAction}
          />
        )}

        {proposal.evaluation_track_name && (
          <PropertyItem
            label={translate('Evaluation track')}
            value={proposal.evaluation_track_name}
            tooltip={translate(
              'Which steps evaluate the proposal, as chosen when it was checked. Not shown to the applicant team.',
            )}
            actions={trackAction}
          />
        )}

        {/* Absent for whoever may not read them: reviewers and experts. */}
        {proposal.contact_emails !== undefined &&
          shouldRenderField(
            fieldStates,
            'contact_emails',
            proposal.contact_emails,
          ) && (
            <PropertyItem
              label={getFieldLabel('contact_emails', labels)}
              value={formatListValue(splitEmailList(proposal.contact_emails))}
              tooltip={translate(
                'Receive a copy of every mail sent to the applicant about this proposal.',
              )}
            />
          )}

        {proposal.supporting_documentation?.length > 0 &&
          commentedRow(
            getFieldLabel('supporting_documentation', labels),
            'comment_project_supporting_documentation',
            translate(
              'Upload additional documents, which support the proposal and help to review it.',
            ),
            <DocumentationFiles files={proposal.supporting_documentation} />,
          )}
      </PropertyList>
    </AccordionCard>
  );
};
