import { FC, useMemo } from 'react';
import { Form } from 'react-final-form';
import {
  proposalProtectedCallsRoundsSchedulePartialUpdate,
  RoundSchedule,
  RoundScheduleStep,
} from 'waldur-js-client';

import { PropertyItem, PropertyList } from 'waldur-ui';

import { DateTimeGroup, NumberGroup, RadioGroup, SubmitButton } from '@/form';
import { translate } from '@/i18n';
import { CloseDialogButton } from '@/modal/CloseDialogButton';
import { ModalDialog } from '@/modal/ModalDialog';
import { useManagedMutation } from '@/modal/useManagedMutation';
import { propVal } from '@/property/propertyFields';
import { callWorkflowDescriptionKey } from '@/proposals/workflow-description/queries';

import { toIsoDate } from '../steps/roundSteps';

import {
  attentionWarnings,
  roundScheduleKey,
  ScheduleSource,
  scheduleSourceLabel,
  scheduleWarningLabel,
} from './roundSchedule';

export interface RoundStepScheduleDialogProps {
  resolve: {
    callUuid: string;
    round: { uuid: string; name: string };
    schedule: Pick<RoundSchedule, 'calendar'>;
    step: RoundScheduleStep;
    refetch?(): void;
  };
}

interface ScheduleValues {
  source: ScheduleSource;
  duration_in_days?: number | string | null;
  due_at?: string | Date | null;
}

/** What a step's schedule in the round becomes when the form is saved:
 * the fields the PATCH sends, a null clearing one. */
export const scheduleBody = (values: ScheduleValues) => {
  if (values.source === 'fixed') {
    return { due_at: toIsoDate(values.due_at) };
  }
  if (values.source === 'round_duration') {
    return {
      due_at: null,
      duration_in_days: Number(values.duration_in_days),
    };
  }
  return { due_at: null, duration_in_days: null };
};

/**
 * A step's schedule in one round: the call's duration, a duration of its
 * own in this round, or a fixed due date. The steps after it move with it;
 * the proposals at the step get the new deadline at once.
 */
export const RoundStepScheduleDialog: FC<RoundStepScheduleDialogProps> = ({
  resolve: { callUuid, round, schedule, step, refetch },
}) => {
  const workingDays = schedule.calendar.count_working_days;
  const save = useManagedMutation<any, any, ScheduleValues>({
    mutationFn: (values) =>
      proposalProtectedCallsRoundsSchedulePartialUpdate({
        path: { uuid: callUuid, obj_uuid: round.uuid },
        body: { step_uuid: step.step_uuid, ...scheduleBody(values) },
      }),
    successMessage: translate('The schedule has been saved.'),
    errorMessage: translate('Unable to save the schedule.'),
    invalidateQueries: [
      { queryKey: roundScheduleKey(callUuid, round.uuid) },
      { queryKey: callWorkflowDescriptionKey(callUuid) },
    ],
    refetch,
  });

  const choices = useMemo(
    () => [
      {
        value: 'call',
        label: translate("The call's duration"),
        description:
          step.call_duration_in_days != null
            ? workingDays
              ? translate('{days} working days', {
                  days: step.call_duration_in_days,
                })
              : translate('{days} days', { days: step.call_duration_in_days })
            : translate('No duration'),
      },
      {
        value: 'round_duration',
        label: translate('A duration for this round'),
      },
      { value: 'fixed', label: translate('A fixed due date') },
    ],
    [step.call_duration_in_days, workingDays],
  );

  const warnings = attentionWarnings(step);
  return (
    <Form<ScheduleValues>
      onSubmit={(values) => save.mutateAsync(values)}
      initialValues={{
        source: step.fixed_due_at
          ? 'fixed'
          : step.round_duration_in_days
            ? 'round_duration'
            : 'call',
        duration_in_days:
          step.round_duration_in_days ?? step.call_duration_in_days ?? null,
        due_at: step.fixed_due_at ?? step.due_at ?? null,
      }}
      render={({ handleSubmit, submitting, values }) => (
        <form onSubmit={handleSubmit}>
          <ModalDialog
            title={translate('Schedule of {step} in {round}', {
              step: step.name,
              round: round.name,
            })}
            footer={
              <>
                <CloseDialogButton variant="tertiary" />
                <SubmitButton
                  submitting={submitting}
                  label={translate('Save')}
                />
              </>
            }
          >
            <PropertyList variant="summary" className="mb-4">
              <PropertyItem
                label={translate('Planned start')}
                value={propVal.date(step.start, { precision: 'datetime' })}
              />
              <PropertyItem
                label={translate('Planned due date')}
                value={propVal.date(step.due_at, { precision: 'datetime' })}
              />
              <PropertyItem
                label={translate('Comes from')}
                value={step.source ? scheduleSourceLabel(step.source) : null}
              />
              {warnings.length ? (
                <PropertyItem
                  label={translate('Warnings')}
                  value={warnings.map(scheduleWarningLabel).join(' ')}
                />
              ) : null}
            </PropertyList>
            <RadioGroup
              name="source"
              label={translate('Due date comes from')}
              choices={choices}
            />
            {values.source === 'round_duration' ? (
              <NumberGroup
                name="duration_in_days"
                label={
                  workingDays
                    ? translate('Duration in working days')
                    : translate('Duration in days')
                }
                required
                min={1}
                max={3650}
                validate={(value: any) =>
                  !value || Number(value) < 1
                    ? translate('Give at least one day.')
                    : undefined
                }
                description={translate(
                  'Counted from when the step starts; the steps after it move with it. Only this round changes.',
                )}
              />
            ) : null}
            {values.source === 'fixed' ? (
              <DateTimeGroup
                name="due_at"
                label={translate('Due date')}
                required
                minDate="today"
                validate={(value: any) =>
                  value ? undefined : translate('Choose a date.')
                }
                description={
                  workingDays
                    ? translate(
                        'The deadline of the step for every proposal of the round. A date on a non-working day moves to the end of the next working day.',
                      )
                    : translate(
                        'The deadline of the step for every proposal of the round.',
                      )
                }
              />
            ) : null}
          </ModalDialog>
        </form>
      )}
    />
  );
};
