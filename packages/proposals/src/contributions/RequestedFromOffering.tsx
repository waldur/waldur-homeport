import { FC } from 'react';
import { formatUsageValue, translate } from 'waldur-i18n-runtime';
import { OfferingComponent } from 'waldur-js-client';

import { getRequestedLines } from '../requestedLines';

/** A requested resource as either app holds it: its limits and offering. */
export interface RequestedRow {
  limits?: unknown;
  requested_offering?: { components?: OfferingComponent[] | null } | null;
}

/** What the proposal asks of the offering, one line per component. */
export const RequestedFromOffering: FC<{
  offeringName: string;
  requested: RequestedRow[];
}> = ({ offeringName, requested }) => {
  const lines = requested.flatMap((row) =>
    getRequestedLines(
      row.limits as Record<string, number>,
      row.requested_offering?.components,
    ),
  );
  if (!lines.length) {
    return null;
  }
  return (
    <div data-testid="contribution-requested">
      <div className="font-semibold">
        {translate('Requested from {offering}', { offering: offeringName })}
      </div>
      <ul className="list-unstyled mb-0">
        {lines.map((line, i) => (
          <li key={`${line.key}-${i}`}>
            <span className="text-quaternary">{line.label}: </span>
            {[formatUsageValue(line.amount), line.unit]
              .filter(Boolean)
              .join(' ')}
          </li>
        ))}
      </ul>
    </div>
  );
};
