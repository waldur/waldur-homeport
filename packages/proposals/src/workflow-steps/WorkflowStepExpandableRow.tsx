import { FC, useContext } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { CallWorkflowStep } from 'waldur-js-client';
import { ExpandableContainer } from 'waldur-table';
import { AppLink, formatListValue, PropertyItem } from 'waldur-ui';

import { SharedFormBadge } from '../callForms/SharedFormBadge';
import { criterionLabel } from '../review/criteriaScore';
import { formatScoreNumber } from '../review/reviewScale';
import { StaffingWarning } from '../roles/StaffingWarning';
import { getAllocationTimeOptions } from '../workflow/constants';
import {
  contributorSourceLabel,
  getResponsibleRoleLabels,
  getTransitionModeLabels,
  hasNegativeOutcome,
  onNegativeLabel,
  outcomeLabel,
} from '../workflow/constants';
import { useWorkflowStepKinds } from '../workflow/queries';

import { WorkflowStepsContext } from './WorkflowStepsContext';

interface OwnProps {
  row: CallWorkflowStep;
  /** Reloads the steps table, given by the table to its expanded rows. */
  fetch?(): void;
}

const getOptions = (row: CallWorkflowStep) => {
  const flags: string[] = [];
  if (row.blind_review) flags.push(translate('Blind review'));
  if (row.has_discussion) flags.push(translate('Discussion'));
  if (row.requires_coi_confirmation)
    flags.push(translate('Conflict-of-interest confirmation'));
  if (row.applicant_visible) flags.push(translate('Visible to applicant'));
  // Only where the applicant has something to wait for: a step they neither
  // see nor get a report of never tells them its outcome.
  if (row.applicant_visibility_timing === 'at_results_publication') {
    if (row.applicant_visible)
      flags.push(translate('Outcome shown when the results are published'));
    else if (row.release_to_applicant)
      flags.push(
        translate('Released report shown when the results are published'),
      );
  }
  return flags;
};

/** A value of a fixed set, by its label: the value itself if it has none. */
const enumLabel = (
  value: string | null | undefined,
  labels: Record<string, string>,
) => (value ? (labels[value] ?? value) : undefined);

const getCriteria = (row: CallWorkflowStep) => {
  const criteria = (row.criteria ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return criteria.map((c) => criterionLabel(c, criteria));
};

export const WorkflowStepExpandableRow: FC<OwnProps> = ({ row, fetch }) => {
  const context = useContext(WorkflowStepsContext);
  const { data: kinds } = useWorkflowStepKinds();
  const kind = kinds?.find((k) => k.id === row.kind);
  const outcomes = (row.allowed_outcomes ?? []).map(outcomeLabel).join(' / ');
  const formHref = row.checklist ? context.stepFormHref?.(row) : undefined;
  const evaluators = context.renderEvaluators?.(row, fetch, context);
  return (
    <>
      <ExpandableContainer asTable>
        <PropertyItem
          label={translate('Description')}
          value={row.description}
        />
        <PropertyItem label={translate('Outcomes')} value={outcomes} />
        {hasNegativeOutcome(kind, row.outcome_set) && row.on_negative && (
          <PropertyItem
            label={translate('On a negative outcome')}
            value={onNegativeLabel(row.on_negative)}
          />
        )}
        <PropertyItem
          label={translate('Checklist')}
          value={
            row.checklist_name && (
              <span className="inline-flex items-center gap-2">
                {formHref ? (
                  <AppLink to={formHref}>{row.checklist_name}</AppLink>
                ) : (
                  row.checklist_name
                )}
                {row.checklist_shared && <SharedFormBadge />}
              </span>
            )
          }
        />
        <PropertyItem
          label={translate('Responsible role')}
          value={enumLabel(row.completer, getResponsibleRoleLabels())}
        />
        {row.contributors_warning && (
          <PropertyItem
            label={translate('Staffing')}
            value={<StaffingWarning warning={row.contributors_warning} />}
          />
        )}
        <PropertyItem
          label={translate('Transition mode')}
          value={enumLabel(row.transition_mode, getTransitionModeLabels())}
        />
        {row.parallel_with_previous && (
          <PropertyItem
            label={translate('Runs')}
            value={translate('Alongside the previous step')}
          />
        )}
        {row.run_condition?.step && (
          <PropertyItem
            label={translate('Runs only when')}
            value={
              row.run_condition.score_spread_above != null
                ? translate(
                    'the scores of {step} lie more than {points} apart',
                    {
                      step:
                        row.run_condition_step_name || row.run_condition.step,
                      points: row.run_condition.score_spread_above,
                    },
                  )
                : translate('{step} ends with {outcomes}', {
                    // The step by name; the stored condition keeps its key.
                    step: row.run_condition_step_name || row.run_condition.step,
                    outcomes: (row.run_condition.outcomes ?? [])
                      .map(outcomeLabel)
                      .join(', '),
                  })
            }
          />
        )}
        {row.requires_coi_confirmation && row.coi_declaration_text && (
          <PropertyItem
            label={translate('Conflict-of-interest declaration')}
            value={row.coi_declaration_text}
          />
        )}
        {row.contributor_source && row.contributor_source !== 'none' && (
          <PropertyItem
            label={translate('Contributors')}
            value={
              row.per_requested_offering
                ? translate('One contribution per requested offering')
                : contributorSourceLabel(row.contributor_source)
            }
          />
        )}
        {row.allows_additional_assessments && (
          <PropertyItem
            label={translate('Additional assessments by the offering’s team')}
            value={translate('Yes')}
          />
        )}
        <PropertyItem
          label={
            row.contributor_source && row.contributor_source !== 'none'
              ? translate('Min contributions')
              : translate('Min reviews')
          }
          value={row.min_contributions}
        />
        <PropertyItem
          label={translate('Max contributions')}
          value={row.max_contributions}
        />
        <PropertyItem
          label={translate('Min score')}
          value={row.min_score_threshold}
        />
        <PropertyItem
          label={translate('Passing line: score')}
          value={
            row.passing_score_total &&
            formatScoreNumber(row.passing_score_total)
          }
        />
        <PropertyItem
          label={translate('Passing line: each criterion')}
          value={
            row.passing_score_per_criterion &&
            formatScoreNumber(row.passing_score_per_criterion)
          }
        />
        {row.is_allocation_decision && (
          <PropertyItem
            label={translate('Allocation timing')}
            value={enumLabel(
              row.allocation_time || 'on_decision',
              Object.fromEntries(
                getAllocationTimeOptions().map((option) => [
                  option.value,
                  option.label,
                ]),
              ),
            )}
          />
        )}
        <PropertyItem
          label={translate('Criteria')}
          value={formatListValue(getCriteria(row), { display: 'stack' })}
        />
        <PropertyItem
          label={translate('Options')}
          value={formatListValue(getOptions(row))}
        />
      </ExpandableContainer>
      {/* Its own container, outside the field table, so it keeps to the
        visible width and its table scrolls within it on a phone. */}
      {evaluators && <ExpandableContainer>{evaluators}</ExpandableContainer>}
    </>
  );
};
