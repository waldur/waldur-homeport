import { FC } from 'react';

import { ResourceRequestsStep } from 'waldur-proposals';
import { StepComponentProps } from 'waldur-wizard';

import { lazyComponent } from '@/core/lazyComponent';
import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';
import {
  applicantChangeNote,
  useActingForApplicant,
  useConfirmApplicantChange,
} from '@/proposals/proposal/actingForApplicant';
import { Proposal, ProposalReview } from '@/proposals/types';

import { AddCommentButton } from '../../create-review/AddCommentButton';
import { FieldReviewComments } from '../../create-review/FieldReviewComments';

import { ResourceRequestTemplates } from './ResourceRequestTemplates';

// Rich text answers need the portal's own markdown rules, which hold against
// its legacy reboot.
import '@/core/SafeMarkdown.scss';

const ResourceRequestFormDialog = lazyComponent(() =>
  import('./ResourceRequestFormDialog').then((module) => ({
    default: module.ResourceRequestFormDialog,
  })),
);

/**
 * The shared step, with what the portal adds to it: reviewers' comments, and
 * asking first when the proposal is changed for its applicant.
 */
export const FormResourceRequestsStep: FC<StepComponentProps> = (props) => {
  const proposal: Proposal = props.params.proposal;
  const { change, readOnly, values, onAddCommentClick } = props.params;
  const reviews: ProposalReview[] = props.params.reviews;
  const confirmChange = useConfirmApplicantChange(proposal);
  const actingForApplicant = useActingForApplicant(proposal);

  return (
    <PortalRequestPresentation>
      <ResourceRequestsStep
        id={props.id}
        proposal={proposal}
        change={change}
        resourceCount={values?.resources_init?.length || 0}
        readOnly={readOnly}
        isCompleted={props.params.isCompleted}
        isRequired={props.params.isRequired}
        isOpen={props.params.isOpen}
        onToggle={props.params.onToggle}
        FormDialog={ResourceRequestFormDialog}
        confirmChange={confirmChange}
        changeNote={actingForApplicant ? applicantChangeNote() : undefined}
        readOnlyActions={
          onAddCommentClick ? (
            <AddCommentButton
              review={reviews?.[0]}
              onClick={() =>
                onAddCommentClick({
                  commentField: 'comment_resource_requests',
                  label: props.title,
                })
              }
            />
          ) : null
        }
        comments={
          <FieldReviewComments
            reviews={reviews}
            fieldName="comment_resource_requests"
            nested
            space={0}
            className="mt-4"
          />
        }
        renderTemplates={({ call, roundTemplates }) => (
          <ResourceRequestTemplates
            call={call}
            roundTemplates={roundTemplates}
            proposal={proposal}
            change={change}
            reviews={reviews}
          />
        )}
      />
    </PortalRequestPresentation>
  );
};
