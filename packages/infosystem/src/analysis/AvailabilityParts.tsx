import { FC } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { Badge, StatCardTone } from 'waldur-ui';

import {
  AvailabilityAnalysis,
  formatDowntime,
  formatPercent,
  getDowntime,
} from './availability';

/** "99.75%", "≤ 99.85% (partial)" or "Unknown". */
export const formatAvailabilityValue = (availability: AvailabilityAnalysis) => {
  if (availability.status === 'known' && availability.value !== null) {
    return formatPercent(availability.value);
  }
  if (availability.status === 'partial' && availability.at_most !== null) {
    return translate('≤ {value} (partial)', {
      value: formatPercent(availability.at_most),
    });
  }
  return translate('Unknown');
};

export const getAvailabilityTone = (
  availability: AvailabilityAnalysis,
): StatCardTone | undefined =>
  availability.meets_target === true
    ? 'success'
    : availability.meets_target === false
      ? 'danger'
      : undefined;

/** "Meets 99.90%" or "Misses 99.90%", when a target is set. */
export const TargetBadge: FC<{ availability: AvailabilityAnalysis }> = ({
  availability,
}) => {
  if (availability.target === null || availability.target === undefined) {
    return null;
  }
  const target = formatPercent(availability.target);
  if (availability.meets_target === null) {
    return (
      <Badge variant="neutral">
        {translate('Target {target}', { target })}
      </Badge>
    );
  }
  return availability.meets_target ? (
    <Badge variant="success">{translate('Meets {target}', { target })}</Badge>
  ) : (
    <Badge variant="danger">{translate('Misses {target}', { target })}</Badge>
  );
};

/** "≈ 21 h 54 m down a year · limited by is-db". */
export const formatAvailabilityLine = (availability: AvailabilityAnalysis) => {
  const downtime = getDowntime(availability);
  const parts = [];
  if (downtime) {
    parts.push(
      availability.status === 'partial'
        ? translate('≥ {duration} down a year', {
            duration: formatDowntime(downtime.year_minutes),
          })
        : translate('≈ {duration} down a year', {
            duration: formatDowntime(downtime.year_minutes),
          }),
    );
  }
  if (availability.limiting_component) {
    parts.push(
      translate('limited by {name}', { name: availability.limiting_component }),
    );
  }
  if (availability.limiting_site) {
    parts.push(
      translate('limited by the site {site}', {
        site: availability.limiting_site,
      }),
    );
  }
  return parts.join(' · ');
};
