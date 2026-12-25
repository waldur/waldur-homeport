import { EvaluationTrack } from 'waldur-js-client';

import { isNegativeOutcome } from './constants';

/** The names of the tracks with `keys`; a key no track has stands as it is. */
export const trackNames = (
  keys: string[] | null | undefined,
  tracks: EvaluationTrack[] | null | undefined,
): string[] =>
  (keys ?? []).map(
    (key) => (tracks ?? []).find((track) => track.key === key)?.name ?? key,
  );

/** The tracks to pick from. */
export const trackOptions = (tracks: EvaluationTrack[] | null | undefined) =>
  (tracks ?? []).map((track) => ({ value: track.key!, label: track.name }));

/** The track a proposal takes when nobody picks one. */
export const defaultTrack = (
  tracks: EvaluationTrack[] | null | undefined,
): string | undefined =>
  (tracks?.find((track) => track.is_default) ?? tracks?.[0])?.key;

/**
 * Whether completing a step with `outcome` puts the proposal on one of its
 * tracks: not when the outcome ends the evaluation.
 */
export const outcomeTakesTrack = (
  tracks: EvaluationTrack[] | null | undefined,
  outcome: string | null | undefined,
  continuesOnNegative: boolean | undefined,
): boolean =>
  !!tracks?.length && (!!continuesOnNegative || !isNegativeOutcome(outcome));
