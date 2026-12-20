import { FC } from 'react';
import { OfferingComponent } from 'waldur-js-client';
import { DASH_ESCAPE_CODE } from 'waldur-table';

import { formatDemandAmount } from './demand/offeringDemand';
import { getRequestedLines } from './requestedLines';

/**
 * What a proposal asks of an offering, for a table cell: one compact line
 * per component, so a long request is never cut off.
 */
export const RequestedLinesCell: FC<{
  limits: Record<string, number> | null | undefined;
  components: OfferingComponent[] | null | undefined;
}> = ({ limits, components }) => {
  const lines = getRequestedLines(limits, components);
  if (!lines.length) {
    return <>{DASH_ESCAPE_CODE}</>;
  }
  return (
    <div className="flex flex-col">
      {lines.map((line) => (
        <span key={line.key} className="whitespace-nowrap">
          <span className="text-quaternary">{line.label}: </span>
          {formatDemandAmount(line.amount, line.unit)}
        </span>
      ))}
    </div>
  );
};
