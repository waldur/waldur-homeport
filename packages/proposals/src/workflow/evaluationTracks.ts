import { translate } from 'waldur-i18n-runtime';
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

/** A track's name, with its priority when it has one. */
export const trackLabel = (
  name: string,
  priority: number | null | undefined,
): string =>
  priority
    ? translate('{name} (priority {priority})', { name, priority })
    : name;

/**
 * The tracks whose proposals go before others, in that order: "EU funding
 * priority, then Resubmission". Tracks of one priority stand together. Empty
 * when the priorities put no track before another, or when no step that is on
 * assigns tracks.
 */
export const tracksGoingFirst = (
  steps: {
    enabled: boolean;
    evaluation_tracks?: EvaluationTrack[] | null;
  }[],
): string => {
  const tracks =
    steps.find((step) => step.enabled && step.evaluation_tracks?.length)
      ?.evaluation_tracks ?? [];
  const priorities = [
    ...new Set(tracks.map((track) => track.priority ?? Infinity)),
  ].sort((a, b) => a - b);
  // The last ones, those without a priority if any, go before nobody.
  return priorities
    .slice(0, -1)
    .map((priority) =>
      tracks
        .filter((track) => track.priority === priority)
        .map((track) => track.name)
        .join(' / '),
    )
    .reduce(
      (earlier, later) =>
        earlier
          ? translate('{earlier}, then {later}', { earlier, later })
          : later,
      '',
    );
};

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
