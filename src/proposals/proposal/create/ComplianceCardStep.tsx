import { FC } from 'react';

import { ComplianceCardView } from 'waldur-proposals';
import { StepComponentProps } from 'waldur-wizard';

import { PortalAnswerComponents } from './ChecklistQuestionInput';

/** A card of a call's form that has sections, as a step of the proposal. */
export const ComplianceCardStep: FC<StepComponentProps> = ({ params }) => (
  <PortalAnswerComponents>
    <ComplianceCardView
      card={params.card}
      values={params.values}
      answerErrors={params.answerErrors}
      isCompleted={params.isCompleted}
      isRequired={params.isRequired}
      isOpen={params.isOpen}
      onToggle={params.onToggle}
    />
  </PortalAnswerComponents>
);
