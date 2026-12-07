import { PropertyItem, PropertyList } from 'waldur-ui';

import { formatDate } from '@/core/dateUtils';
import { isFeatureVisible } from '@/features/connect';
import { MarketplaceFeatures } from '@/FeaturesEnums';
import { translate } from '@/i18n';
import { propVal } from '@/property/propertyFields';
import { formatRoundCutoff } from '@/proposals/roundCutoff';

import { CallDurationPolicy } from '../CallDurationPolicy';
import { Call } from '../types';
import { getRoundsWithStatus } from '../utils';

interface CallDetailsHeaderBodyProps {
  call: Call;
}

type RoundWithStatus = ReturnType<typeof getRoundsWithStatus>[number];

const byStart = (a: RoundWithStatus, b: RoundWithStatus) =>
  new Date(a.start_time).getTime() - new Date(b.start_time).getTime();

/**
 * The round the call's header is about: the one open for submissions, else
 * the next one scheduled, else the last one that ended -- whatever order
 * the rounds come in.
 */
export const pickHeaderRound = (rounds: Call['rounds']) => {
  const withStatus = getRoundsWithStatus(rounds ?? []).sort(byStart);
  return (
    withStatus.find((round) => round.status?.value === 'open') ??
    withStatus.find((round) => round.status?.value === 'scheduled') ??
    withStatus.filter((round) => round.status?.value === 'ended').pop()
  );
};

/** Where an ended round's proposals stand: submissions are over, the call
 * may well still be running them. */
const endedRoundStage = (round: RoundWithStatus) =>
  ({
    evaluating: translate('Its proposals are being evaluated.'),
    deciding: translate('Its proposals are being decided.'),
    results_published: translate('Its results are published.'),
    closed: translate('The round is closed.'),
  })[(round as any).lifecycle_state as string] ?? null;

export const CallDetailsHeaderBody = (props: CallDetailsHeaderBodyProps) => {
  if (isFeatureVisible(MarketplaceFeatures.call_only)) {
    return null;
  }
  const nextRound = pickHeaderRound(props.call.rounds);
  if (!nextRound) {
    return (
      <p className="text-tertiary mb-0">
        {translate('The call has no rounds yet.')}
      </p>
    );
  }
  return (
    <>
      {nextRound.status?.value === 'open' && (
        <PropertyList variant="summary">
          <PropertyItem
            label={translate('Open round started')}
            value={propVal.date(nextRound.start_time, {
              precision: 'datetime',
            })}
          />
          <PropertyItem
            label={translate('Open round ends')}
            value={
              nextRound.cutoff_time
                ? propVal.date(nextRound.cutoff_time, { precision: 'datetime' })
                : formatRoundCutoff(nextRound)
            }
          />
          <PropertyItem
            label={translate('Project duration')}
            value={<CallDurationPolicy call={props.call} />}
          />
        </PropertyList>
      )}
      {/* The call itself may well be active: only its submissions are
          over, until another round is scheduled. */}
      {nextRound.status?.value === 'ended' && (
        <p className="text-secondary mb-0" data-testid="no-open-round">
          {translate(
            'No round is open for submissions: the last one closed on {date}.',
            { date: formatDate(nextRound.cutoff_time) },
          )}{' '}
          {endedRoundStage(nextRound)}
        </p>
      )}
      {nextRound.status?.value === 'scheduled' && (
        <PropertyList variant="summary">
          <PropertyItem
            label={translate('Next round starts')}
            value={propVal.date(nextRound.start_time, {
              precision: 'datetime',
            })}
          />
          <PropertyItem
            label={translate('Next round ends')}
            value={
              nextRound.cutoff_time
                ? propVal.date(nextRound.cutoff_time, { precision: 'datetime' })
                : formatRoundCutoff(nextRound)
            }
          />
          <PropertyItem
            label={translate('Project duration')}
            value={<CallDurationPolicy call={props.call} />}
          />
        </PropertyList>
      )}
    </>
  );
};
