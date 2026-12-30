import { ComponentProps, FC } from 'react';

import { WorkflowTimeline as SharedWorkflowTimeline } from 'waldur-proposals';

import {
  showsWorkflowSteps,
  usesCallVocabulary,
} from '@/proposals/presentation';
import { useUser } from '@/workspace/hooks';

import { isOnProposalTeam } from '../team/teamRules';

/** The shared tracker, told who reads it and how this deployment words it. */
export const WorkflowTimeline: FC<
  Omit<
    ComponentProps<typeof SharedWorkflowTimeline>,
    'isApplicant' | 'callVocabulary' | 'showSteps'
  >
> = (props) => (
  <SharedWorkflowTimeline
    {...props}
    isApplicant={isOnProposalTeam(useUser(), props.proposal)}
    callVocabulary={usesCallVocabulary()}
    showSteps={showsWorkflowSteps()}
  />
);
