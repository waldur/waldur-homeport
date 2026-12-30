import { FC, ReactNode } from 'react';
import {
  formatRelative,
  formatUsageValue,
  translate,
} from 'waldur-i18n-runtime';
import {
  ProposalWorkflowStepInstance,
  StepContribution,
} from 'waldur-js-client';
import { PropertyItem, PropertyList } from 'waldur-ui';

import { getRequestedLines } from '../requestedLines';
import { AmountsComparison } from '../requests/AmountsComparison';
import { ReopenedNotice } from '../review/ReopenedNotice';

import { ContributionOutcomeBadge } from './ContributionOutcomeBadge';
import { delegationLine } from './contributionText';
import { getRecommendableComponents, RequestRow } from './recommendedAmounts';

/**
 * What the one who fills the contribution is asked to do: the step's own
 * description of the work (or, without one, a plain line for it), then
 * answering the step's form where it has one and submitting an outcome.
 */
const ContributionGuidance: FC<{
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
}> = ({ step, contribution }) => {
  const outcomes = step.contribution_outcomes ?? [];
  return (
    <div
      className="flex flex-col gap-1.5 rounded-lg bg-secondary p-3"
      data-testid="contribution-guidance"
    >
      <div className="font-semibold">{translate('What is asked of you')}</div>
      <p className="mb-0 text-secondary whitespace-pre-line">
        {step.step_description ||
          (contribution.is_per_offering && contribution.offering_name
            ? translate(
                'Assess whether this proposal can be served by {offering}.',
                { offering: contribution.offering_name },
              )
            : translate('Give your assessment of this proposal.'))}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-quaternary text-xs">
          {step.checklist_status?.has_checklist
            ? translate('Fill in the form, then submit one of:')
            : translate('Submit one of:')}
        </span>
        {outcomes.map((outcome) => (
          <ContributionOutcomeBadge key={outcome} outcome={outcome} />
        ))}
      </div>
    </div>
  );
};

/** What the proposal asks of the offering, as the resource requests' own
 *  expanded row lists it: a heading, then one label and amount per line. */
const RequestedAmounts: FC<{ requested: RequestRow[] }> = ({ requested }) => {
  const lines = requested.flatMap((row) =>
    getRequestedLines(
      row.limits as Record<string, number>,
      row.requested_offering?.components,
    ),
  );
  if (!lines.length) return null;
  return (
    <div data-testid="contribution-requested">
      <h6 className="mb-2.5 text-primary">{translate('Requested amounts')}</h6>
      <PropertyList variant="summary" termWidth="175px">
        {lines.map((line, index) => (
          <PropertyItem
            key={`${line.key}-${index}`}
            label={line.label}
            value={[formatUsageValue(line.amount), line.unit]
              .filter(Boolean)
              .join(' ')}
          />
        ))}
      </PropertyList>
    </div>
  );
};

/** What the offering's team recommended, beside what was requested. */
const RecommendedAmounts: FC<{
  requested: RequestRow[];
  contribution: StepContribution;
}> = ({ requested, contribution }) => {
  const components = getRecommendableComponents(
    requested,
    contribution.requested_offering_uuid,
  );
  return (
    <div data-testid="contribution-recommended">
      <AmountsComparison
        id={`contribution-${contribution.uuid}`}
        components={components.map(({ component }) => component)}
        requested={Object.fromEntries(
          components.map(({ component, requested: amount }) => [
            component.type,
            amount,
          ]),
        )}
        recommended={contribution.recommended_limits}
      />
    </div>
  );
};

interface ContributionDetailsProps {
  step: ProposalWorkflowStepInstance;
  contribution: StepContribution;
  /** What the proposal asks of the contribution's offering, when it is one
   *  offering's to make. */
  requested?: RequestRow[];
  /** Shown in place of the request, as what an extension asks. */
  asked?: ReactNode;
  /** Whether the viewer may fill it in now, and is told how. */
  fillable: boolean;
  /** What the page adds below: the form, its answers, buttons. */
  children?: ReactNode;
}

/**
 * A contribution's open row: who holds it, what the proposal asks of the
 * offering and what its team recommends, what the viewer is to do, and what
 * was said with it. Its status, outcome and dates are the row's cells.
 */
export const ContributionDetails: FC<ContributionDetailsProps> = ({
  step,
  contribution,
  requested,
  asked,
  fillable,
  children,
}) => {
  const delegation = delegationLine(contribution);
  return (
    // On phones a table's open row is as wide as its content; these texts
    // wrap at the screen's width instead, and only a nested table scrolls.
    <div
      className="flex flex-col gap-2.5 max-sm:w-full!"
      data-testid="contribution-details"
    >
      {delegation && (
        <div className="text-quaternary" data-testid="contribution-delegate">
          {delegation}
        </div>
      )}
      {contribution.is_picked && contribution.picked_by_full_name && (
        <div className="text-quaternary" data-testid="contribution-picked">
          {translate('Picked by {name} {time}', {
            name: contribution.picked_by_full_name,
            time: formatRelative(contribution.picked_at),
          })}
        </div>
      )}
      {asked ??
        (requested?.length ? (
          Object.keys(contribution.recommended_limits ?? {}).length ? (
            <RecommendedAmounts
              requested={requested}
              contribution={contribution}
            />
          ) : (
            <RequestedAmounts requested={requested} />
          )
        ) : null)}

      {fillable && (
        <ContributionGuidance step={step} contribution={contribution} />
      )}

      <ReopenedNotice own={fillable} reopening={contribution.reopening} />

      {/* What the team said, as label and value: the summary leaves out
          what they did not write. */}
      {(contribution.conditions || contribution.comment) && (
        <PropertyList variant="summary" termWidth="175px">
          <PropertyItem
            label={translate('Conditions')}
            value={contribution.conditions}
            valueClass="whitespace-pre-line"
          />
          <PropertyItem
            label={translate('Comment')}
            value={contribution.comment}
            valueClass="whitespace-pre-line"
          />
        </PropertyList>
      )}
      {children}
    </div>
  );
};
