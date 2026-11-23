import { FC, ReactNode } from 'react';
import { Analysis } from 'waldur-js-client';

import { StatCardGridItem, StatCardLink, Tag, Tooltip } from 'waldur-ui';

import { translate } from '@/i18n';

import { summarizeAnalysis } from './summary';

/** How many names a summary card shows before "+N more". */
const MAX_CHIPS = 3;

/**
 * A few names as chips, the rest behind "+N more" with every one of them in
 * its tooltip. `relative` keeps the chips above a card's overlay link, so
 * the tooltip opens on hover.
 */
export const NameChips: FC<{ names: string[]; max?: number }> = ({
  names,
  max = MAX_CHIPS,
}) => {
  if (!names.length) return null;
  const shown = names.slice(0, max);
  const rest = names.slice(max);
  return (
    <span className="relative flex flex-wrap gap-1" data-testid="name-chips">
      {shown.map((name) => (
        <Tag key={name} size="sm">
          {name}
        </Tag>
      ))}
      {rest.length > 0 && (
        <Tooltip label={rest.join(', ')}>
          <Tag size="sm" className="text-tertiary">
            {translate('+{count} more', { count: rest.length })}
            {/* The hidden names, for whoever cannot hover. */}
            <span className="sr-only">{`: ${rest.join(', ')}`}</span>
          </Tag>
        </Tooltip>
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
      <NameChips names={names} />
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

/**
 * The resilience figures, as both the Resilience and the Dashboard tabs show
 * them: sites, single points of failure and availability. A volume
 * component counts as its machine's, so neither is listed twice.
 */
export const getResilienceStats = (
  data: Analysis,
  link?: StatCardLink,
): StatCardGridItem[] => {
  const summary = summarizeAnalysis(data);
  const unmapped = summary.withoutSite.length
    ? formatUnmapped(summary.withoutSite.length)
    : undefined;
  const spof = summary.singlePointsOfFailure;
  const availabilityKnown = data.availability.status !== 'unknown';
  return [
    {
      label: translate('Sites spanned'),
      value: summary.sites.length
        ? summary.sites.length
        : translate('No known site'),
      footer: <Footer line={unmapped} names={summary.sites} namesFirst />,
      link,
    },
    {
      label: translate('Single points of failure'),
      value: spof.length,
      tone: spof.length ? 'danger' : 'success',
      footer: spof.length ? <Footer names={spof} /> : translate('None found'),
      link,
    },
    {
      label: translate('Availability'),
      value: availabilityKnown
        ? data.availability.status
        : translate('Unknown'),
      footer: summary.missingPromises.length ? (
        <Footer
          line={formatMissingPromises(summary.missingPromises.length)}
          names={summary.missingPromises}
        />
      ) : (
        data.availability.reason || undefined
      ),
      link,
    },
  ];
};
