import { useQuery } from '@tanstack/react-query';
import {
  proposalProtectedCallsRoundsScheduleRetrieve,
  RoundScheduleStep,
} from 'waldur-js-client';

import { translate } from '@/i18n';

/**
 * A round's step schedule, as the backend plans it on the call's working
 * calendar: every reader of a round's dates -- the timeline, the round's
 * Steps panel and the dialog that changes a step -- reads this one query.
 */
export const roundScheduleKey = (callUuid: string, roundUuid: string) => [
  'RoundSchedule',
  callUuid,
  roundUuid,
];

export const useRoundSchedule = (
  callUuid: string,
  roundUuid: string,
  enabled = true,
) =>
  useQuery({
    queryKey: roundScheduleKey(callUuid, roundUuid),
    queryFn: () =>
      proposalProtectedCallsRoundsScheduleRetrieve({
        path: { uuid: callUuid, obj_uuid: roundUuid },
      }).then((response) => response.data),
    enabled,
    refetchOnWindowFocus: false,
    // Read by those who configure the call; anyone else gets a 404 and
    // the round's own due dates.
    retry: false,
  });

export type ScheduleSource = NonNullable<RoundScheduleStep['source']>;
export type ScheduleWarning = RoundScheduleStep['warnings'][number];

/** Where a step's date in the round comes from, for people. */
export const scheduleSourceLabel = (source: ScheduleSource | null) =>
  ({
    call: translate("Call's duration"),
    round_duration: translate("Round's duration"),
    fixed: translate('Fixed date'),
  })[source ?? ''] ?? '';

/** Short form of the source, on a bar of the timeline. */
export const scheduleSourceMark = (source: ScheduleSource | null) =>
  ({
    round_duration: translate('round'),
    fixed: translate('fixed'),
  })[source ?? ''] ?? '';

export const scheduleWarningLabel = (warning: ScheduleWarning) =>
  ({
    non_working_day: translate(
      'The fixed date falls on a non-working day: moved to the next working day.',
    ),
    past_decision_date: translate("Due after the round's decision date."),
    before_start: translate('Due before the step starts.'),
    no_duration: translate('No duration: the step adds no time.'),
  })[warning] ?? warning;

/** Warnings worth drawing attention to; a step without a duration is not
 * one, it is drawn as a point. */
export const attentionWarnings = (step: RoundScheduleStep) =>
  step.warnings.filter((warning) => warning !== 'no_duration');
