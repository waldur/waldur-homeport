import { useQuery } from '@tanstack/react-query';
import { FC } from 'react';
import { EvaluationTrack } from 'waldur-js-client';

import {
  callFieldConfigQuery,
  CommentedField,
  ProjectDetailsSummary as SharedProjectDetailsSummary,
} from 'waldur-proposals';

import { lazyComponent } from '@/core/lazyComponent';
import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';
import { CompactEditButton } from '@/form/CompactEditButton';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';
import { isOnProposalTeam } from '@/proposals/team/teamRules';
import { Proposal, ProposalReview } from '@/proposals/types';
import { useUser } from '@/workspace/hooks';

import { AddCommentButton } from '../create-review/AddCommentButton';
import { FieldReviewComments } from '../create-review/FieldReviewComments';

import { changePanelLabel } from './changePanelLabel';
import { DocumentationFiles } from './DocumentationFiles';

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
  onAddCommentClick?(field: CommentedField): void;
  /** The viewer may move the proposal to another panel of its call. */
  canChangePanel?: boolean;
  /** The tracks the viewer may move the proposal between; none otherwise. */
  changeableTracks?: EvaluationTrack[];
  refetch?(): void;
}

/**
 * The shared card of the project details, with what only the portal adds:
 * the reviewers' comments and the call team's changes.
 */
export const ProjectDetailsSummary: FC<ProjectDetailsSummaryProps> = ({
  proposal,
  reviews,
  onAddCommentClick,
  canChangePanel,
  changeableTracks,
  refetch,
}) => {
  const { openDialog } = useModal();
  const user = useUser();
  const { data: call } = useQuery(callFieldConfigQuery(proposal.call_uuid));

  const reviewParts = (field: CommentedField) => ({
    comments: reviews?.some((review) => review?.[field.commentField]) && (
      <FieldReviewComments
        reviews={reviews}
        fieldName={field.commentField}
        space={0}
        className="mt-3"
      />
    ),
    actions: onAddCommentClick && (
      <AddCommentButton
        review={reviews?.[0]}
        onClick={() => onAddCommentClick(field)}
        size="sm"
      />
    ),
  });

  return (
    <SharedProjectDetailsSummary
      proposal={proposal}
      onTeam={isOnProposalTeam(user, proposal)}
      scienceDomainsEnabled={isFeatureVisible(ProjectFeatures.science_domain)}
      documents={
        <DocumentationFiles files={proposal.supporting_documentation} />
      }
      reviewParts={reviewParts}
      panelAction={
        canChangePanel && (
          <CompactEditButton
            tooltip={changePanelLabel(call?.proposal_field_config?.labels)}
            onClick={() =>
              openDialog(ChangePanelDialog, { resolve: { proposal, refetch } })
            }
          />
        )
      }
      resubmissionAction={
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
      trackAction={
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
  );
};
