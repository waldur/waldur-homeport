import { FC } from 'react';
import { formatUsageValue, translate } from 'waldur-i18n-runtime';
import { OrderAward } from 'waldur-js-client';
import { DASH_ESCAPE_CODE } from 'waldur-table';

import { componentLabel, componentUnit } from '../requestedLines';

/** A component of the awarded offering, as the order or offering lists it. */
export interface AwardComponent {
  type: string;
  name?: string;
  measured_unit?: string | null;
  limit_period?: string | null;
}

export interface AwardLimitLine {
  key: string;
  label: string;
  unit: string;
  awarded: number | null;
  requested: number | null;
}

const asNumber = (value: unknown): number | null =>
  typeof value === 'number' ? value : null;

/**
 * What the award grants beside what the applicant asked for, one line per
 * component: named and in the offering's order where its components are
 * known, by type otherwise.
 */
export const getAwardLimitLines = (
  award: Pick<OrderAward, 'awarded_limits' | 'requested_limits'>,
  components?: AwardComponent[] | null,
): AwardLimitLine[] => {
  const awarded = award.awarded_limits ?? {};
  const requested = award.requested_limits ?? {};
  const types = [
    ...new Set([...Object.keys(awarded), ...Object.keys(requested)]),
  ];
  const known = (components ?? []).filter((c) => types.includes(c.type));
  const ordered = [
    ...known.map((c) => c.type),
    ...types.filter((type) => !known.some((c) => c.type === type)),
  ];
  return ordered.map((type) => {
    const component = known.find((c) => c.type === type);
    return {
      key: type,
      label: component
        ? componentLabel({ name: component.name ?? '', type })
        : type,
      unit: component ? componentUnit(component) : '',
      awarded: asNumber(awarded[type]),
      requested: award.requested_limits ? asNumber(requested[type]) : null,
    };
  });
};

/** An amount of a component in its unit ("40,000 hours"), or a dash. */
export const formatComponentAmount = (
  value: number | null | undefined,
  unit = '',
) =>
  value === null || value === undefined
    ? DASH_ESCAPE_CODE
    : [formatUsageValue(value), unit].filter(Boolean).join(' ');

/**
 * The award's amounts: what is granted and, for an item the applicant asked
 * for, what they asked. An item the call manager added has no request.
 */
export const OrderAwardLimits: FC<{
  award: Pick<OrderAward, 'awarded_limits' | 'requested_limits'>;
  components?: AwardComponent[] | null;
}> = ({ award, components }) => {
  const lines = getAwardLimitLines(award, components);
  if (!lines.length) {
    return <>{DASH_ESCAPE_CODE}</>;
  }
  return (
    <div className="flex flex-col">
      {lines.map((line) => (
        <span key={line.key}>
          <span className="text-quaternary">{line.label}: </span>
          {award.requested_limits
            ? translate('{awarded} awarded of {requested} requested', {
                awarded: formatComponentAmount(line.awarded, line.unit),
                requested: formatComponentAmount(line.requested, line.unit),
              })
            : translate('{awarded} awarded', {
                awarded: formatComponentAmount(line.awarded, line.unit),
              })}
        </span>
      ))}
    </div>
  );
};
