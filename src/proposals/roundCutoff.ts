import { useQuery } from '@tanstack/react-query';

import { translate } from '@/i18n';
import { findAllocationDecision } from '@/proposals/workflow/constants';
import {
  callWorkflowStepsKey,
  fetchCallWorkflowSteps,
} from '@/proposals/workflow/queries';

export {
  continuouslyOpenLabel,
  formatRoundCutoff,
  isOpenEnded,
} from 'waldur-proposals';

interface CallTiming {
  evaluation_start?: string | null;
  publish_results?: string | null;
}

/**
 * Why the call cannot run a round without a cut-off, or null. Mirrors the
 * backend: nothing may wait for a cut-off that never comes.
 */
export const openEndedRoundBlockedReason = (
  call: CallTiming,
  allocationTime?: string | null,
): string | null => {
  if (call.evaluation_start && call.evaluation_start !== 'on_submission') {
    return translate(
      'The call starts evaluation at the round cut-off, so its rounds need one.',
    );
  }
  if (call.publish_results && call.publish_results !== 'immediately') {
    return translate(
      'The call publishes results with the round, so its rounds need a cut-off.',
    );
  }
  if (allocationTime === 'fixed_date') {
    return translate(
      "The call allocates on the round's fixed date, so its rounds need a cut-off.",
    );
  }
  return null;
};

export const useOpenEndedRoundBlockedReason = (
  call: CallTiming & { uuid: string },
): string | null => {
  const { data: steps } = useQuery({
    queryKey: callWorkflowStepsKey(call.uuid),
    queryFn: () => fetchCallWorkflowSteps(call.uuid),
  });
  return openEndedRoundBlockedReason(
    call,
    findAllocationDecision(steps)?.allocation_time,
  );
};
