import { formatDateTime, translate } from 'waldur-i18n-runtime';

interface WithCutoff {
  cutoff_time?: string | null;
}

/** A round without a cut-off stays open until a call manager closes it. */
export const isOpenEnded = (round?: WithCutoff | null): boolean =>
  Boolean(round) && !round.cutoff_time;

export const continuouslyOpenLabel = () => translate('Continuously open');

/**
 * The round's cut-off as text: the date, or "Continuously open" for a round
 * without one. Null without a round.
 */
export const formatRoundCutoff = (
  round: WithCutoff | null | undefined,
  format: (value: string) => string = formatDateTime,
): string | null => {
  if (!round) return null;
  return round.cutoff_time
    ? format(round.cutoff_time)
    : continuouslyOpenLabel();
};
