import { useQuery } from '@tanstack/react-query';
import { translate } from 'waldur-i18n-runtime';
import { proposalPublicCallsRetrieve } from 'waldur-js-client';

import { formatPrepaidMonths } from '../configuration/projectDetailsFields';
import { getLongestPrepaidMonths } from '../requests/prepaidDuration';
import { useProposalResourceRows } from '../useProposalResourceRows';

/**
 * How long the awarded project will run, as the backend decides it.
 *
 * Mirrors `proposal/utils.py::project_end_date` in waldur-mastermind, which
 * is the only place the length is actually resolved: a call that fixes the
 * duration fixes it for every project it awards, and that figure is also the
 * ceiling for any prepaid subscription requested under the call (see
 * getPrepaidMonthsCap). A call that offers a list of lengths lets the length
 * chosen from it decide (the applicant's, then the award's). Only a call that
 * does neither lets the longest subscription requested decide, since the
 * project cannot end before it does.
 * A length in months and a length in days are never converted into each
 * other: a day count is true only relative to the date it was measured from,
 * and the allocation date is unknown while the proposal is being written.
 *
 * Neither → null. The project is open-ended, and nothing here invents a figure
 * for it; `Proposal.duration_in_days` is no longer asked of the applicant.
 */
export type ProjectDuration = { months: number } | { days: number } | null;

export const getProjectDuration = (
  prepaidMonths: number | null | undefined,
  fixedDays?: number | null,
  chosenMonths?: number | null,
): ProjectDuration => {
  if (fixedDays && fixedDays > 0) {
    return { days: fixedDays };
  }
  if (chosenMonths && chosenMonths > 0) {
    return { months: chosenMonths };
  }
  if (prepaidMonths && prepaidMonths > 0) {
    return { months: prepaidMonths };
  }
  return null;
};

export const formatProjectDuration = (
  duration: ProjectDuration,
): string | null => {
  if (!duration) {
    return null;
  }
  if ('months' in duration) {
    return formatPrepaidMonths(duration.months);
  }
  return duration.days === 1
    ? translate('1 day')
    : translate('{count} days', { count: duration.days });
};

/**
 * Cache key for a partial call fetch.
 *
 * The field selector belongs in the key, not only in the request. Two callers
 * asking for different slices of the same call are asking different questions,
 * and sharing one cache entry hands whichever loses the race a payload without
 * the field it came for — silently, since the field is simply absent rather
 * than wrong.
 *
 * ProjectDetailsStep (`fixed_duration_in_days`) and ProjectDetailsSummary
 * (`proposal_field_config`) render on the same page and did exactly that: the
 * duration went unprefilled, or the configured fields fell back to defaults,
 * depending on which resolved first.
 *
 * Sorted so two callers naming the same fields in a different order still
 * share the entry they should share.
 */
export const publicCallKey = (uuid: string, fields: readonly string[]) =>
  ['Call', uuid, [...fields].sort().join(',')] as const;

const FIXED_DURATION_FIELDS = ['fixed_duration_in_days'] as const;

/**
 * The call's fixed duration, for the surfaces that state how long the awarded
 * project will run (see projectDuration.ts). One query, shared by every panel
 * on the page that names it.
 */
export const useCallFixedDuration = (callUuid?: string) => {
  const { data } = useQuery({
    queryKey: publicCallKey(callUuid, FIXED_DURATION_FIELDS),
    queryFn: () =>
      proposalPublicCallsRetrieve({
        path: { uuid: callUuid },
        query: { field: FIXED_DURATION_FIELDS },
      }).then((response) => response.data),
    enabled: Boolean(callUuid),
    refetchOnWindowFocus: false,
  });
  return data?.fixed_duration_in_days ?? null;
};

/**
 * The length the awarded project will have, from the same inputs allocation
 * reads: the call's fixed duration, else the length chosen from the call's
 * list, else the longest subscription requested. Both queries are shared with
 * the summary panel, so no extra requests.
 */
export const useProjectDuration = (proposal?: {
  uuid: string;
  call_uuid?: string;
  requested_duration_months?: number | null;
}): ProjectDuration => {
  const { data: rows } = useProposalResourceRows(proposal?.uuid);
  const fixedDays = useCallFixedDuration(proposal?.call_uuid);
  return getProjectDuration(
    getLongestPrepaidMonths(rows),
    fixedDays,
    proposal?.requested_duration_months,
  );
};
