import { translate } from 'waldur-i18n-runtime';
import { Proposal } from 'waldur-js-client';
import { PropertyItem } from 'waldur-ui';

import { formatPrepaidMonths } from '../configuration/projectDetailsFields';

/** The project length the award grants, beside the request where they
 * differ. Nothing where the award names none. */
export const AwardedDurationItem = ({
  proposal: {
    awarded_duration_months: awarded,
    requested_duration_months: requested,
  },
}: {
  proposal: Pick<
    Proposal,
    'awarded_duration_months' | 'requested_duration_months'
  >;
}) =>
  awarded ? (
    <PropertyItem
      variant="summary"
      label={translate('Awarded duration')}
      value={
        <>
          {formatPrepaidMonths(awarded)}
          {requested && awarded !== requested ? (
            <span className="text-quaternary ms-1.5 text-xs">
              {translate('Requested: {duration}', {
                duration: formatPrepaidMonths(requested),
              })}
            </span>
          ) : null}
        </>
      }
    />
  ) : null;
