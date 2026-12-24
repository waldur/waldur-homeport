import { ArrowSquareOutIcon, WarningIcon, XIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { formatDate, formatDateTime, translate } from 'waldur-i18n-runtime';
import {
  RoundSchedule,
  RoundScheduleStep,
  RoundScheduleWarningEnum,
  WorkflowDescription,
} from 'waldur-js-client';
import {
  attentionWarnings,
  onCalendar,
  RoundPlan,
  roundPlans,
  scheduleWarningLabel,
  RoundTimeline,
  scheduleSourceLabel,
} from 'waldur-proposals';
import {
  AlertItem,
  AppLink,
  buttonVariants,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  BaseButton,
  PropertyItem,
  PropertyList,
  Select,
} from 'waldur-ui';

import { roundStepsUrl } from '../../links';
import {
  decisionLateness,
  decisionStepKey,
  defaultRoundIndex,
} from '../../schedule';

/** A link out of the app, as the app's other pages draw one. */
const LINK_CLASSES =
  'inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand';

const anchorText = (schedule: RoundSchedule) => {
  const date = formatDateTime(onCalendar(schedule.anchor, schedule));
  return (
    {
      evaluation_started: translate(
        'Counted from when its evaluation started, {date}.',
        { date },
      ),
      cutoff: translate('Counted from its cut-off, {date}.', { date }),
      start: translate('Counted from its start, {date}: it has no cut-off.', {
        date,
      }),
    }[schedule.anchor_source] ?? translate('Counted from {date}.', { date })
  );
};

const decisionText = (schedule: RoundSchedule, target: number | null) => {
  if (!schedule.decision_date) {
    return translate(
      "It has no decision date: set the round's allocation date, or the call's decision target.",
    );
  }
  const date = formatDate(onCalendar(schedule.decision_date, schedule));
  return schedule.decision_date_source === 'allocation_date'
    ? translate("It decides on {date}, the round's allocation date.", { date })
    : translate(
        "It decides on {date}: the cut-off plus the call's target of {days} days.",
        { date, days: target ?? '?' },
      );
};

const roundLabel = (
  name: string | null,
  cutoff: string | null,
  index: number,
) =>
  name ||
  (cutoff
    ? translate('Round with cut-off {date}', { date: formatDate(cutoff) })
    : translate('Round {number}', { number: index + 1 }));

/** A round's plan, as the round picker keeps it: by its round's uuid. */
const planKey = (plan: RoundPlan, position: number) =>
  plan.roundUuid || plan.schedule?.round_uuid || `#${position}`;

/** The round to open on: the next to decide, else the last one. */
const defaultIndex = (plans: RoundPlan[]) =>
  Math.min(
    defaultRoundIndex(plans.map((plan) => plan.schedule)),
    Math.max(0, plans.length - 1),
  );

/** The steps of the round that need a look, by what is wrong with them. */
const groupedWarnings = (schedule: RoundSchedule) => {
  const groups = new Map<RoundScheduleWarningEnum, RoundScheduleStep[]>();
  for (const step of schedule.steps) {
    for (const warning of attentionWarnings(step)) {
      groups.set(warning, [...(groups.get(warning) ?? []), step]);
    }
  }
  return [...groups.entries()];
};

/** More about the step chosen on the timeline, and where to change it. */
const StepDetail = ({
  step,
  schedule,
  unit,
  changeUrl,
  onClose,
}: {
  step: RoundScheduleStep;
  /** Whose working calendar the step's times are read on. */
  schedule: RoundSchedule;
  unit: string;
  changeUrl?: string;
  onClose(): void;
}) => {
  const warnings = attentionWarnings(step);
  const days = (count: number | null) =>
    count == null ? null : translate('{count} {unit}', { count, unit });
  return (
    <section
      className="mt-4 rounded-lg border border-secondary p-4"
      aria-label={step.name}
      data-testid="timeline-step-detail"
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h3 className="m-0 text-sm font-semibold text-primary">{step.name}</h3>
        <span className="flex-1" />
        {changeUrl ? (
          <AppLink to={changeUrl} className={LINK_CLASSES}>
            {translate('Change in this round')}
            <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
          </AppLink>
        ) : null}
        <BaseButton
          variant="tertiary"
          size="sm"
          label={translate('Close')}
          iconNode={<XIcon weight="bold" />}
          onClick={onClose}
        />
      </div>
      <PropertyList variant="summary" termWidth="lg">
        <PropertyItem label={translate('Starts')}>
          {formatDateTime(onCalendar(step.start, schedule))}
        </PropertyItem>
        <PropertyItem label={translate('Due')}>
          {step.due_at
            ? formatDateTime(onCalendar(step.due_at, schedule))
            : null}
        </PropertyItem>
        <PropertyItem label={translate('Duration')}>
          {days(step.duration_in_days)}
        </PropertyItem>
        <PropertyItem label={translate('Date from')}>
          {step.source ? scheduleSourceLabel(step.source) : null}
        </PropertyItem>
        {step.source !== 'call' && step.call_duration_in_days != null ? (
          <PropertyItem label={translate("Call's duration")}>
            {days(step.call_duration_in_days)}
          </PropertyItem>
        ) : null}
        <PropertyItem label={translate('Proposals at this step')}>
          {step.proposals_at_step}
        </PropertyItem>
        {warnings.length ? (
          <PropertyItem label={translate('Needs a look')}>
            <span className="text-warning">
              {warnings.map(scheduleWarningLabel).join(' ')}
            </span>
          </PropertyItem>
        ) : null}
      </PropertyList>
    </section>
  );
};

/**
 * Each round's plan of the evaluation on the working calendar, one round at
 * a time: when it decides, whether its decision step is on time, and every
 * step's bar. Read-only: a round's own dates are changed, and its schedule
 * applied, in the round's Steps panel of the portal.
 */
export const RoundPlansCard = ({
  callUuid,
  description,
}: {
  callUuid: string;
  description: WorkflowDescription;
}) => {
  const plans = useMemo(() => roundPlans(description), [description]);
  // The round shown, by its uuid: the plans are read again after a save,
  // and the round to open by default may then be another one.
  const [chosen, setChosen] = useState<string | undefined>(() => {
    const position = defaultIndex(plans);
    return plans.length ? planKey(plans[position], position) : undefined;
  });
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [highlightKeys, setHighlightKeys] = useState<string[]>([]);

  if (!description.call.rounds.length || !plans.length) {
    return (
      <Card bordered data-testid="round-plans">
        <CardContent>
          <p className="text-sm text-tertiary" data-testid="no-rounds">
            {translate(
              "The call has no rounds yet. Once it has one, the round's plan shows here: when each step starts and is due on the working calendar.",
            )}
          </p>
        </CardContent>
      </Card>
    );
  }

  const found = plans.findIndex(
    (candidate, position) => planKey(candidate, position) === chosen,
  );
  const index = found >= 0 ? found : defaultIndex(plans);
  const plan = plans[index];
  const schedule = plan.schedule;
  const unit = schedule?.calendar.count_working_days
    ? translate('working days')
    : translate('days');
  const lateness = schedule
    ? decisionLateness(schedule, decisionStepKey(description))
    : undefined;
  const dueDate = lateness
    ? formatDate(onCalendar(lateness.dueAt, schedule))
    : '';
  const roundUuid = plan.roundUuid || schedule?.round_uuid;
  const options = plans.map((candidate, position) => ({
    value: position,
    label: roundLabel(candidate.name, candidate.cutoff, position),
  }));
  const warnings = schedule ? groupedWarnings(schedule) : [];
  const selected = schedule?.steps.find((step) => step.key === selectedKey);

  return (
    <div data-testid="round-plans">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {plans.length > 1 ? (
          <div className="w-80">
            <Select
              aria-label={translate('Round')}
              options={options}
              value={options[index]}
              onChange={(option: { value: number } | null) => {
                const position = option?.value ?? 0;
                setChosen(planKey(plans[position], position));
                setSelectedKey(null);
              }}
              isClearable={false}
              isSearchable={false}
            />
          </div>
        ) : null}
        <span className="flex-1" />
        {roundUuid ? (
          <AppLink
            to={roundStepsUrl(callUuid, roundUuid)}
            className={LINK_CLASSES}
          >
            {translate('Change this round')}
            <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
          </AppLink>
        ) : null}
      </div>
      {schedule?.pending_changes_count ? (
        <AlertItem
          type="floating"
          className="mb-4"
          variant="warning"
          data-testid="pending-changes"
          title={
            schedule.pending_changes_count === 1
              ? translate('A running deadline differs from the schedule')
              : translate(
                  '{count} running deadlines differ from the schedule',
                  {
                    count: schedule.pending_changes_count,
                  },
                )
          }
          body={translate(
            'The working calendar changed after these steps started. Their deadlines stay as they are until they are applied.',
          )}
          actions={
            <AppLink
              to={roundStepsUrl(callUuid, schedule.round_uuid)}
              className={buttonVariants({ variant: 'tertiary', size: 'sm' })}
            >
              {translate('Apply the schedule')}
              <ArrowSquareOutIcon weight="bold" aria-hidden="true" />
            </AppLink>
          }
        />
      ) : null}
      <Card bordered>
        <CardHeader>
          <div>
            <CardTitle>{options[index].label}</CardTitle>
            <CardDescription>
              {schedule ? (
                <>
                  {anchorText(schedule)}{' '}
                  {decisionText(
                    schedule,
                    description.call.target_decision_days,
                  )}
                  {lateness ? (
                    <>
                      {' '}
                      <span data-testid="decision-lateness">
                        {!lateness.late ? (
                          <span className="text-success">
                            {translate(
                              'Its decision step is due {date}: on time.',
                              { date: dueDate },
                            )}
                          </span>
                        ) : lateness.daysLate ? (
                          <strong className="text-danger">
                            {translate(
                              'Its decision step is due {date}: {count} {unit} late.',
                              { date: dueDate, count: lateness.daysLate, unit },
                            )}
                          </strong>
                        ) : (
                          <strong className="text-danger">
                            {translate(
                              'Its decision step is due {date}, later that day than the decision.',
                              { date: dueDate },
                            )}
                          </strong>
                        )}
                      </span>
                    </>
                  ) : null}
                </>
              ) : (
                translate(
                  "The round's schedule could not be read; the bars follow the call's durations.",
                )
              )}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <RoundTimeline
            plan={plan}
            countsWorkingDays={Boolean(schedule?.calendar.count_working_days)}
            selectedKey={selectedKey}
            onSelect={setSelectedKey}
            highlightKeys={highlightKeys}
          />
          {selected ? (
            <StepDetail
              step={selected}
              schedule={schedule!}
              unit={unit}
              changeUrl={
                roundUuid ? roundStepsUrl(callUuid, roundUuid) : undefined
              }
              onClose={() => setSelectedKey(null)}
            />
          ) : (
            <p className="mt-2 mb-0 text-xs text-tertiary">
              {translate(
                'Point at a step for its dates, or select it for more.',
              )}
            </p>
          )}
          {warnings.length ? (
            <ul
              className="mt-3 flex flex-col gap-1 text-sm"
              data-testid="round-warnings"
            >
              {warnings.map(([warning, steps]) => (
                <li key={warning}>
                  {/* Hover or focus points its steps out; choosing it shows
                      the first of them. */}
                  <button
                    type="button"
                    className="flex w-full items-start gap-2 rounded-sm text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    onMouseEnter={() =>
                      setHighlightKeys(steps.map((step) => step.key))
                    }
                    onMouseLeave={() => setHighlightKeys([])}
                    onFocus={() =>
                      setHighlightKeys(steps.map((step) => step.key))
                    }
                    onBlur={() => setHighlightKeys([])}
                    onClick={() => setSelectedKey(steps[0].key)}
                  >
                    <WarningIcon
                      weight="bold"
                      className="mt-0.5 shrink-0 text-warning"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="text-warning">
                        {scheduleWarningLabel(warning)}
                      </span>{' '}
                      <span className="text-tertiary">
                        {steps.map((step) => step.name).join(', ')}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
};
