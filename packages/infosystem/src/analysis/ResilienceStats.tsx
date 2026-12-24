import { FC, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { DASH, StatCardGridItem, StatCardLink, Tooltip } from 'waldur-ui';

import {
  AnalysisData,
  AvailabilityAnalysis,
  getAvailability,
  getSinglePointReasonLabel,
  SinglePoint,
} from './availability';
import {
  formatAvailabilityLine,
  formatAvailabilityValue,
  TargetBadge,
} from './AvailabilityParts';
import { HowItWorksLink } from './HowItWorksButton';
import { summarizeAnalysis } from './summary';

/** How many names a summary card shows before "+N more". */
const MAX_NAMES = 3;

/**
 * A few names as plain text, the rest behind "+N more" with every one of
 * them in its tooltip. `relative` keeps the tooltip above a card's overlay
 * link, so it opens on hover.
 */
export const NameList: FC<{ names: string[]; max?: number }> = ({
  names,
  max = MAX_NAMES,
}) => {
  if (!names.length) return null;
  const shown = names.slice(0, max).join(', ');
  const rest = names.slice(max);
  return (
    <span className="relative" data-testid="name-list">
      {shown}
      {rest.length > 0 && (
        <>
          {' '}
          <Tooltip label={rest.join(', ')}>
            <span className="underline decoration-dotted">
              {translate('+{count} more', { count: rest.length })}
              {/* The hidden names, for whoever cannot hover. */}
              <span className="sr-only">{`: ${rest.join(', ')}`}</span>
            </span>
          </Tooltip>
        </>
      )}
    </span>
  );
};

/**
 * One line of context and a few names as chips, as the dashboard cards read.
 * `namesFirst` puts the chips over the line, when the line is an aside about
 * what the names leave out.
 */
const Footer: FC<{
  line?: ReactNode;
  names?: string[];
  namesFirst?: boolean;
}> = ({ line, names = [], namesFirst }) => {
  if (!line && !names.length) return null;
  const text = line ? <span>{line}</span> : null;
  return (
    <span className="flex flex-col gap-1.5">
      {!namesFirst && text}
      <NameList names={names} />
      {namesFirst && text}
    </span>
  );
};

const formatUnmapped = (count: number) =>
  count === 1
    ? translate('1 component has no site mapping')
    : translate('{count} components have no site mapping', { count });

const formatMissingPromises = (count: number) =>
  count === 1
    ? translate('1 offering promises no availability')
    : translate('{count} offerings promise no availability', { count });

/** "db (single copy)", or the bare name for the older analysis. */
const formatSinglePoint = ({ name, reason }: SinglePoint) =>
  reason
    ? translate('{name} ({reason})', {
        name,
        reason: getSinglePointReasonLabel(reason),
      })
    : name;

const AvailabilityFooter: FC<{
  data: AnalysisData;
  availability: AvailabilityAnalysis;
  showHowItWorks: boolean;
}> = ({ data, availability, showHowItWorks }) => {
  const line = formatAvailabilityLine(availability);
  const missing = availability.missing_promises.map((item) => item.offering);
  return (
    <span className="flex flex-col gap-1.5" data-testid="availability-footer">
      {line && <span>{line}</span>}
      {missing.length > 0 && (
        <Footer
          line={formatMissingPromises(missing.length)}
          names={missing}
          namesFirst
        />
      )}
      {(availability.target !== null || showHowItWorks) && (
        <span className="relative flex flex-wrap items-center gap-2">
          <TargetBadge availability={availability} />
          {showHowItWorks && <HowItWorksLink analysis={data} />}
        </span>
      )}
    </span>
  );
};

/** A figure to show: a value, or the upper bound of a partial one. */
const isAvailabilityKnown = (availability: AvailabilityAnalysis) =>
  (availability.status === 'known' && availability.value !== null) ||
  (availability.status === 'partial' && availability.at_most !== null);

const getAvailabilityStat = (
  data: AnalysisData,
  missingPromises: string[],
  link?: StatCardLink,
): StatCardGridItem => {
  const availability = getAvailability(data);
  if (!availability) {
    // The older analysis: it names the offerings without a promise only.
    const legacy = data.availability as { status: string; reason?: string };
    return {
      label: translate('Availability'),
      value:
        legacy.status && legacy.status !== 'unknown' ? legacy.status : DASH,
      footer: missingPromises.length ? (
        <Footer
          line={formatMissingPromises(missingPromises.length)}
          names={missingPromises}
        />
      ) : (
        legacy.reason || undefined
      ),
      link,
    };
  }
  return {
    label: translate('Availability'),
    value: isAvailabilityKnown(availability)
      ? formatAvailabilityValue(availability)
      : DASH,
    footer: (
      <AvailabilityFooter
        data={data}
        availability={availability}
        // The tile links elsewhere on the dashboard; the dialog opens on
        // the Resilience tab, where the tile does not.
        showHowItWorks={!link}
      />
    ),
    link,
  };
};

/**
 * The resilience figures, as both the Resilience and the Dashboard tabs show
 * them: sites, single points of failure and availability. A volume
 * component counts as its machine's, so neither is listed twice.
 */
export const getResilienceStats = (
  data: AnalysisData,
  link?: StatCardLink,
): StatCardGridItem[] => {
  const summary = summarizeAnalysis(data);
  const unmapped = summary.withoutSite.length
    ? formatUnmapped(summary.withoutSite.length)
    : undefined;
  const spof = summary.singlePointsOfFailure;
  return [
    {
      label: translate('Sites spanned'),
      value: summary.sites.length || DASH,
      footer: <Footer line={unmapped} names={summary.sites} namesFirst />,
      link,
    },
    {
      label: translate('Single points of failure'),
      value: spof.length,
      footer: spof.length ? (
        <Footer names={spof.map(formatSinglePoint)} />
      ) : undefined,
      link,
    },
    getAvailabilityStat(data, summary.missingPromises, link),
  ];
};
