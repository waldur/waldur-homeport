import { StepContribution } from 'waldur-js-client';

/**
 * Whether another assessment was picked over the offering's own `assessment`.
 * Whoever reads it may not read the other.
 */
export const isOverruled = (
  assessment: Pick<StepContribution, 'is_additional' | 'stands' | 'status'>,
): boolean =>
  assessment.status === 'submitted' &&
  !assessment.is_additional &&
  !assessment.stands;

/**
 * The outcome of `assessment` while it counts: one withdrawn after it was
 * submitted keeps its outcome on record but gives no verdict.
 */
export const verdictOf = <T extends string>(assessment: {
  outcome?: T;
  status?: StepContribution['status'];
}): T | undefined =>
  assessment.status === 'submitted' ? assessment.outcome : undefined;

/**
 * The names of the offerings with several submitted assessments the viewer
 * is to pick from, none of them picked yet.
 */
export const offeringsToPickFor = (
  contributions: StepContribution[],
): string[] => {
  const names = new Map<string, string>();
  for (const contribution of contributions) {
    if (
      contribution.can_pick &&
      contribution.requested_offering_uuid &&
      // A step of an extension runs again: a pick is of one run.
      !contributions.some(
        (other) =>
          other.is_picked &&
          other.proposal_step_uuid === contribution.proposal_step_uuid &&
          other.requested_offering_uuid ===
            contribution.requested_offering_uuid,
      )
    ) {
      names.set(
        contribution.requested_offering_uuid,
        contribution.offering_name || '',
      );
    }
  }
  return [...names.values()];
};
