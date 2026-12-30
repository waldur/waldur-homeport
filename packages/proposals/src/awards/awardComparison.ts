import { AwardedResource, RequestedResource } from 'waldur-js-client';

/** What became of a request in the award. */
export type AwardChange =
  'unchanged' | 'changed' | 'moved' | 'added' | 'removed';

/** One line of the award set against the request it came from, if any. */
export interface AwardComparisonRow {
  uuid: string;
  requested?: RequestedResource;
  awarded?: AwardedResource;
  change: AwardChange;
  /** Options the award answers differently from the request, if any. */
  changedOptions?: string[];
  /** The options the line answers, as shown; see getAwardOptionLines. */
  optionLines?: AwardOptionLine[];
}

/**
 * Whether the line's awarded amounts can be read against the requested ones,
 * component by component: not for an item nobody requested, nor for one moved
 * to another offering, which has other components.
 */
export const isAwardComparable = ({ requested, awarded }: AwardComparisonRow) =>
  Boolean(requested) &&
  (!awarded ||
    awarded.requested_offering.uuid === requested.requested_offering.uuid);

/** One option of an award line: its awarded value, and the requested one where
 * the two differ. */
export interface AwardOptionLine {
  key: string;
  label: string;
  value: string | null;
  /** Present only when the award answers the option differently. */
  requested?: string | null;
}
