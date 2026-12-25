import { useQuery } from '@tanstack/react-query';
import { FC, useMemo } from 'react';
import { EvaluationTrack, proposalPublicCallsRetrieve } from 'waldur-js-client';

import { formatScienceFields } from 'waldur-proposals';
import { AccordionCard, Badge, PropertyItem, PropertyList } from 'waldur-ui';

import { lazyComponent } from '@/core/lazyComponent';
import { CompactEditButton } from '@/form/CompactEditButton';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { propVal } from '@/property/propertyFields';
import { publicCallKey } from '@/proposals/callQueries';
import { splitEmailList } from '@/proposals/emailList';
import { isOnProposalTeam } from '@/proposals/team/teamRules';
import { Proposal, ProposalReview } from '@/proposals/types';
import { useUser } from '@/workspace/hooks';

import { sectionOpenProps, useSectionOpenState } from '../sectionOpen';

import { CommentSection } from './CommentSection';
import { DocumentationFiles } from './DocumentationFiles';
import { getFieldStates, shouldRenderField } from './proposalFields';
import { earlierProposalLabel } from './ResubmissionField';

const ChangePanelDialog = lazyComponent(() =>
  import('./ChangePanelDialog').then((module) => ({
    default: module.ChangePanelDialog,
  })),
);

const ChangeEvaluationTrackDialog = lazyComponent(() =>
  import('./ChangeEvaluationTrackDialog').then((module) => ({
    default: module.ChangeEvaluationTrackDialog,
  })),
);

const ReviewResubmissionDialog = lazyComponent(() =>
  import('./ReviewResubmissionDialog').then((module) => ({
    default: module.ReviewResubmissionDialog,
  })),
);

interface ProjectDetailsSummaryProps {
  proposal: Proposal;
  reviews?: ProposalReview[];
  onAddCommentClick?({ commentField, label }): void;
  /** The viewer may move the proposal to another panel of its call. */
  canChangePanel?: boolean;
  /** The tracks the viewer may move the proposal between; none otherwise. */
  changeableTracks?: EvaluationTrack[];
  refetch?(): void;
}

const FIELD_CONFIG_FIELDS = ['proposal_field_config'] as const;

export const ProjectDetailsSummary: FC<ProjectDetailsSummaryProps> = ({
  proposal,
  reviews,
  onAddCommentClick,
  canChangePanel,
  changeableTracks,
  refetch,
}) => {
  const openState = useSectionOpenState();
  const { openDialog } = useModal();
  // Which fields this call asked for. Same fetch as ProjectDetailsStep, so the
  // two share a React Query cache entry when both are on screen.
  const { data: call } = useQuery({
    queryKey: publicCallKey(proposal.call_uuid, FIELD_CONFIG_FIELDS),
    queryFn: () =>
      proposalPublicCallsRetrieve({
        path: { uuid: proposal.call_uuid },
        query: { field: FIELD_CONFIG_FIELDS },
      }).then((response) => response.data),
    enabled: !!proposal.call_uuid,
    refetchOnWindowFocus: false,
  });

  const user = useUser();
  const fieldStates = useMemo(
    () => getFieldStates(call?.proposal_field_config),
    [call],
  );

  return (
    <AccordionCard
      id="step-project"
      title={translate('Project details')}
      subtitle={
        isOnProposalTeam(user, proposal)
          ? translate('Basic information about your research project.')
          : translate('Basic information about the research project.')
      }
      {...sectionOpenProps(openState, 'step-project', false)}
    >
      {/* Laid out as the application form's answers below it. Top-aligned:
          a summary or description runs to several lines. */}
      <PropertyList alignTop>
        <CommentSection
          label={translate('Name')}
          valueField="name"
          commentField="comment_project_title"
          tooltip={translate(
            'Short title for the project, which explains the project goal as much as possible.',
          )}
          proposal={proposal}
          onAddCommentClick={onAddCommentClick}
          reviews={reviews}
        />

        {shouldRenderField(
          fieldStates,
          'project_summary',
          proposal.project_summary,
        ) && (
          <CommentSection
            label={translate('Summary')}
            valueField="project_summary"
            commentField="comment_project_summary"
            tooltip={translate('Brief description of the project.')}
            onAddCommentClick={onAddCommentClick}
            reviews={reviews}
            proposal={proposal}
          />
        )}

        {shouldRenderField(
          fieldStates,
          'description',
          proposal.description,
        ) && (
          <CommentSection
            label={translate('Description')}
            valueField="description"
            commentField="comment_project_description"
            tooltip={translate(
              'Explanation of the scientific case of the project for which the resources are intended to be used.',
            )}
            onAddCommentClick={onAddCommentClick}
            reviews={reviews}
            proposal={proposal}
          />
        )}

        {shouldRenderField(
          fieldStates,
          'science_fields',
          proposal.science_fields,
        ) && (
          <PropertyItem
            label={translate('Science fields')}
            value={formatScienceFields(proposal.science_fields)}
            tooltip={translate(
              'Research fields of the project, each with its share. The largest share decides the panel.',
            )}
          />
        )}

        {(proposal.panel_name || canChangePanel) && (
          <PropertyItem
            label={translate('Panel')}
            value={proposal.panel_name}
            tooltip={translate(
              "The call's panel evaluating the proposal, by its research domain. Not shown to the applicant team.",
            )}
            actions={
              canChangePanel && (
                <CompactEditButton
                  tooltip={translate('Change panel')}
                  onClick={() =>
                    openDialog(ChangePanelDialog, {
                      resolve: { proposal, refetch },
                    })
                  }
                />
              )
            }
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
            actions={
              proposal.resubmission_reviewable && (
                <CompactEditButton
                  tooltip={
                    proposal.resubmission_confirmed_at
                      ? translate('Remove the resubmission link')
                      : translate('Review resubmission')
                  }
                  onClick={() =>
                    openDialog(ReviewResubmissionDialog, {
                      resolve: { proposal, refetch },
                    })
                  }
                />
              )
            }
          />
        )}

        {proposal.evaluation_track_name && (
          <PropertyItem
            label={translate('Evaluation track')}
            value={proposal.evaluation_track_name}
            tooltip={translate(
              'Which steps evaluate the proposal, as chosen when it was checked. Not shown to the applicant team.',
            )}
            actions={
              !!changeableTracks?.length && (
                <CompactEditButton
                  tooltip={translate('Change evaluation track')}
                  onClick={() =>
                    openDialog(ChangeEvaluationTrackDialog, {
                      resolve: { proposal, tracks: changeableTracks, refetch },
                    })
                  }
                />
              )
            }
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
              label={translate('Contact emails')}
              value={propVal.list(splitEmailList(proposal.contact_emails))}
              tooltip={translate(
                'Receive a copy of every mail sent to the applicant about this proposal.',
              )}
            />
          )}

        {proposal.supporting_documentation?.length > 0 && (
          <CommentSection
            label={translate('Supporting documentation')}
            valueField="supporting_documentation"
            commentField="comment_project_supporting_documentation"
            tooltip={translate(
              'Upload additional documents, which support the proposal and help to review it.',
            )}
            onAddCommentClick={onAddCommentClick}
            reviews={reviews}
            proposal={proposal}
          >
            <DocumentationFiles files={proposal.supporting_documentation} />
          </CommentSection>
        )}
      </PropertyList>
    </AccordionCard>
  );
};
