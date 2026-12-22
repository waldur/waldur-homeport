import { translate } from 'waldur-i18n-runtime';
import { ExpertAvailability } from 'waldur-js-client';

/** Where a round's availability stands for the expert. */
export type AvailabilityStatus = 'available' | 'unavailable' | 'unanswered';

/**
 * What counts for the round: the call managers' decision when they made
 * one, else the expert's own answer; with neither, nothing is answered yet
 * and the backend counts the expert as not available.
 */
export const availabilityStatus = (
  row: Pick<ExpertAvailability, 'office_decision' | 'expert_answer'>,
): AvailabilityStatus => {
  const decided = row.office_decision || row.expert_answer;
  return decided === 'available' || decided === 'unavailable'
    ? decided
    : 'unanswered';
};

/** Whether the call managers' decision, not the expert's answer, counts. */
export const isDecidedByOffice = (
  row: Pick<ExpertAvailability, 'office_decision'>,
) => Boolean(row.office_decision);

export const availabilityLabel = (status: AvailabilityStatus) =>
  ({
    available: translate('Available'),
    unavailable: translate('Not available'),
    unanswered: translate('Not answered'),
  })[status];

/** The rounds the expert has not answered for and the office has not
 * decided either: what the page asks them to answer. */
export const countUnanswered = (rows: ExpertAvailability[]) =>
  rows.filter((row) => availabilityStatus(row) === 'unanswered').length;

/** The soonest cut-off still ahead that the expert has not answered for
 * and the office has not decided either, of rows that come the soonest
 * first. The listing also keeps rounds past their cut-off until their
 * results are out; those are no longer the next one. */
export const firstUnanswered = (
  rows: ExpertAvailability[] | undefined,
  now: Date = new Date(),
) =>
  (rows ?? []).find(
    (row) =>
      availabilityStatus(row) === 'unanswered' &&
      (!row.round_cutoff_time || new Date(row.round_cutoff_time) > now),
  );

/** The body of an answer: the note trimmed, the rest as given. */
export const availabilityAnswerBody = (
  roundUuid: string,
  values: { available: AvailabilityStatus; note?: string },
) => ({
  round_uuid: roundUuid,
  available: values.available === 'available',
  note: (values.note ?? '').trim(),
});
