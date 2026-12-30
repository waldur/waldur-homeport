import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';

import { ProposalRef } from '../types';

import { ComplianceStatusBadge } from './ComplianceStatusBadge';
import {
  ChecklistBadgeStatus,
  ChecklistStep,
  StepChecklistForm,
} from './StepChecklistForm';

/** A step's form inside a contribution's open row: its name, and how much of
 *  it is answered, above the questions. */
export const ContributionFormFrame: FC<{
  step: ChecklistStep;
  badgeStatus: ChecklistBadgeStatus | null;
  children: ReactNode;
}> = ({ step, badgeStatus, children }) => (
  <div className="mt-3">
    <div className="flex justify-between items-center mb-3">
      <h5 className="mb-0">
        {step.checklist_status?.checklist_name || translate('Checklist')}
      </h5>
      <ComplianceStatusBadge status={badgeStatus} />
    </div>
    {children}
  </div>
);

/** The form of a contribution's step, filled in and saved in its open row. */
export const ContributionForm: FC<{
  proposal: ProposalRef;
  step: ChecklistStep;
  contributionUuid: string;
  notes?: Record<string, string>;
}> = ({ proposal, step, contributionUuid, notes }) => (
  <StepChecklistForm
    proposalUuid={proposal.uuid}
    step={step}
    canEdit
    contributionUuid={contributionUuid}
    notes={notes}
    saveLabel={translate('Save answers')}
    renderFrame={({ children, badgeStatus }) => (
      <ContributionFormFrame step={step} badgeStatus={badgeStatus}>
        {children}
      </ContributionFormFrame>
    )}
  />
);
