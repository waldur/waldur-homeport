import { FC, useCallback, useMemo, useRef, useState } from 'react';
import { WorkflowDescription } from 'waldur-js-client';

import { Select } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { ExportMenu } from '@/core/diagram/ExportMenu';
import { ScrollRegion } from '@/core/diagram/ScrollRegion';
import { lazyComponent } from '@/core/lazyComponent';
import { translate } from '@/i18n';
import { useModal } from '@/modal/actions';

import { PanelHeaderControls } from '../PanelHeaderControls';
import { useValidationDrawingExport } from '../validationExport';

import { PlannedRow, postAwardPlans, roundPlans } from './schedule';
import { WorkflowGantt } from './WorkflowGantt';

import './WorkflowDiagram.scss';

const RoundStepScheduleDialog = lazyComponent(() =>
  import('@/proposals/round/schedule/RoundStepScheduleDialog').then((m) => ({
    default: m.RoundStepScheduleDialog,
  })),
);

const sourceLabel = (source: string | null) =>
  ({
    allocation_date: translate(
      "from the round's cut-off to its allocation date",
    ),
    target_decision_days: translate("the call's target time to decision"),
    review_duration_in_days: translate("the round's review duration"),
  })[source ?? ''] ?? '';

/**
 * The planned timeline of the workflow per round: whether its steps fit
 * between the round's cut-off and the decision. Steps of a stage run
 * together, a stage ends with its longest step, and the critical path is
 * drawn darker; bars past the decision are red. A call's round follows its
 * own schedule on the working calendar, its days off shaded; those who may
 * change the call click a bar to change that step in the round.
 */
export const WorkflowTimelinePanel: FC<{
  description: WorkflowDescription;
  name: string;
  /** The call, whose rounds' schedules a bar opens; none for a template. */
  callUuid?: string;
  canEdit?: boolean;
}> = ({ description, name, callUuid, canEdit }) => {
  const { openDialog } = useModal();
  const svgRef = useRef<SVGSVGElement>(null);
  const getSvg = useCallback(() => svgRef.current, []);
  // On the Validation page the panel's own Export carries PNG and SVG.
  const exportedByPanel = useValidationDrawingExport(
    getSvg,
    `${name}-timeline`,
  );
  const plans = useMemo(() => roundPlans(description), [description]);
  const afterAward = useMemo(() => postAwardPlans(description), [description]);
  const [index, setIndex] = useState(0);
  const plan = plans[Math.min(index, plans.length - 1)];
  const editRow = useCallback(
    (row: PlannedRow) => {
      if (!callUuid || !plan.schedule || !plan.roundUuid || !row.scheduled)
        return;
      openDialog(RoundStepScheduleDialog, {
        resolve: {
          callUuid,
          round: { uuid: plan.roundUuid, name: plan.schedule.round_name },
          schedule: plan.schedule,
          step: row.scheduled,
        },
      });
    },
    [callUuid, plan, openDialog],
  );
  const calendar = plan.schedule?.calendar;
  const options = plans.map((candidate, position) => ({
    value: position,
    label:
      candidate.name ||
      (candidate.cutoff
        ? translate('Round with cut-off {date}', {
            date: formatDate(candidate.cutoff),
          })
        : translate('Round {number}', { number: position + 1 })),
  }));
  return (
    <div data-testid="workflow-timeline-panel">
      <PanelHeaderControls className="flex flex-wrap items-center gap-2.5 mb-2.5">
        {plans.length > 1 ? (
          <div className="min-w-60">
            <Select
              aria-label={translate('Round')}
              options={options}
              value={options[index]}
              onChange={(option: any) => setIndex(option?.value ?? 0)}
              isClearable={false}
              isSearchable={false}
              size="lg"
            />
          </div>
        ) : null}
        {exportedByPanel ? null : (
          <div className="ms-auto flex gap-1.5">
            <ExportMenu getSvg={getSvg} name={`${name}-timeline`} />
          </div>
        )}
      </PanelHeaderControls>
      <p className="mb-1.5" data-testid="timeline-summary">
        {translate('The critical path takes {days} days.', {
          days: Math.round(plan.totalDays),
        })}{' '}
        {plan.decisionDay != null ? (
          <>
            {translate('The decision is due after {days} days ({source}).', {
              days: Math.round(plan.decisionDay),
              source: sourceLabel(plan.decisionSource),
            })}{' '}
            {plan.overrunDays ? (
              <strong className="text-danger" data-testid="timeline-overrun">
                {translate('It runs {days} days over.', {
                  days: plan.overrunDays,
                })}
              </strong>
            ) : (
              // The 700 step: the success colour itself is under 4.5:1.
              <span className="text-success">{translate('It fits.')}</span>
            )}
          </>
        ) : (
          <span className="text-quaternary">
            {translate(
              "No decision date is known: set the round dates or the call's target time to decision.",
            )}
          </span>
        )}
      </p>
      {calendar ? (
        <p
          className="text-quaternary text-xs mb-1.5"
          data-testid="timeline-calendar"
        >
          {calendar.count_working_days
            ? translate(
                'Durations count working days ({timezone}); weekends, public holidays and closures are shaded.',
                { timezone: calendar.timezone },
              )
            : translate(
                'Durations count calendar days: the working calendar of the call is off.',
              )}{' '}
          {canEdit && callUuid
            ? translate(
                'Click a step to change its duration or due date in this round.',
              )
            : null}
          {plan.schedule?.pending_changes_count ? (
            <strong
              className="text-warning ms-1"
              data-testid="timeline-pending"
            >
              {translate(
                "{count} running deadline(s) differ from the schedule: apply them from the round's Steps tab.",
                { count: plan.schedule.pending_changes_count },
              )}
            </strong>
          ) : null}
        </p>
      ) : null}
      {plan.openEnded ? (
        <p className="text-quaternary text-xs mb-1.5">
          {translate(
            "An open-ended round has no cut-off: days count from each proposal's submission.",
          )}
        </p>
      ) : null}
      {description.schedule.steps_without_duration.length ? (
        <p className="text-quaternary text-xs mb-1.5">
          {translate(
            'Steps without a duration are drawn as points and add no time: {steps}.',
            {
              steps: description.schedule.steps_without_duration
                .map(
                  (key) =>
                    description.steps.find((step) => step.key === key)?.name ??
                    key,
                )
                .join(', '),
            },
          )}
        </p>
      ) : null}
      <ScrollRegion
        className="workflow-diagram-scroll"
        label={translate('Planned timeline')}
      >
        <WorkflowGantt
          plan={plan}
          svgRef={svgRef}
          onEditRow={canEdit && callUuid ? editRow : undefined}
        />
      </ScrollRegion>
      {afterAward.map((phasePlan) => (
        <div
          key={phasePlan.phase}
          className="mt-3"
          data-testid={`timeline-${phasePlan.phase}`}
        >
          <h6 className="mb-1">
            {phasePlan.phase === 'extension'
              ? translate('After the award: extension request')
              : translate('After the award: final report')}
          </h6>
          <p className="text-quaternary text-xs mb-1.5">
            {phasePlan.phase === 'extension'
              ? phasePlan.projectEndOffsetDays != null
                ? translate(
                    "Each time the team asks to extend, up to {days} days before the project's end. It takes {total} days.",
                    {
                      days: phasePlan.projectEndOffsetDays,
                      total: phasePlan.totalDays,
                    },
                  )
                : translate(
                    "Each time the team asks to extend, until the project's end. It takes {total} days.",
                    { total: phasePlan.totalDays },
                  )
              : translate(
                  "Opens {days} days before the project's end. It takes {total} days.",
                  {
                    days: phasePlan.projectEndOffsetDays ?? 0,
                    total: phasePlan.totalDays,
                  },
                )}
          </p>
          <ScrollRegion
            className="workflow-diagram-scroll"
            label={
              phasePlan.phase === 'extension'
                ? translate('After the award: extension request')
                : translate('After the award: final report')
            }
          >
            <WorkflowGantt plan={phasePlan} />
          </ScrollRegion>
        </div>
      ))}
    </div>
  );
};
