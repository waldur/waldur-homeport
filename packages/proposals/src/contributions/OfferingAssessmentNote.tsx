import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { OfferingAssessment } from 'waldur-js-client';

import { contributionStatusLabel } from '../outcomes';

import { verdictOf } from './assessments';
import { ContributionOutcomeBadge } from './ContributionOutcomeBadge';
import { StandingBadge } from './StandingBadge';

/**
 * What the per-offering assessment concluded about one requested offering:
 * the outcome, and the conditions of a conditional acceptance, for whoever
 * decides the allocation.
 */
export const OfferingAssessmentNote: FC<{ assessment: OfferingAssessment }> = ({
  assessment,
}) => (
  <div
    className="flex flex-col gap-1 items-start"
    data-testid="offering-assessment"
  >
    <span className="text-quaternary text-xs">
      {assessment.is_additional
        ? translate('{step} (additional assessment)', {
            step: assessment.step_name,
          })
        : assessment.step_name}
    </span>
    <span className="flex flex-wrap gap-1">
      <ContributionOutcomeBadge
        outcome={verdictOf(assessment)}
        fallback={contributionStatusLabel(assessment.status)}
      />
      <StandingBadge assessment={assessment} />
    </span>
    {assessment.status === 'submitted' && assessment.contributor_full_name && (
      <span className="text-quaternary text-xs">
        {translate('Submitted by {name}', {
          name: assessment.contributor_full_name,
        })}
      </span>
    )}
    {assessment.status === 'submitted' && assessment.conditions && (
      <span className="text-quaternary text-xs wrap-anywhere">
        {translate('Conditions: {conditions}', {
          conditions: assessment.conditions,
        })}
      </span>
    )}
  </div>
);
