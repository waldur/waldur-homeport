import classNames from 'classnames';
import { FC, Fragment, ReactNode } from 'react';
import { translate } from 'waldur-i18n-runtime';
import { RequestedResource } from 'waldur-js-client';
import { renderFieldOrDash } from 'waldur-table';
import { Badge, BadgeVariant, PropertyItem } from 'waldur-ui';

import { offeringRequestedTotals } from '../contributions/recommendedAmounts';
import { AmountsComparison } from '../requests/AmountsComparison';
import { MissingOptionsHint } from '../requests/MissingOptionsHint';
import {
  getRequestableComponents,
  getRowLimits,
  hasRequestedAmount,
} from '../requests/requestedResourceCost';
import { ProposalResource } from '../requests/types';

import { AwardComparisonRow, isAwardComparable } from './awardComparison';

type AwardChange = Exclude<AwardComparisonRow['change'], 'unchanged'>;

const CHANGE_VARIANTS: Record<AwardChange, BadgeVariant> = {
  changed: 'warning',
  moved: 'info',
  added: 'success',
  removed: 'danger',
};

const changeLabel = (change: AwardChange) =>
  ({
    changed: translate('Changed'),
    moved: translate('Moved'),
    added: translate('Added'),
    removed: translate('Not awarded'),
  })[change];

/**
 * How an awarded item differs from the request. An item awarded as requested
 * gets no badge: the award is called out only where it differs.
 */
export const AwardChangeBadge: FC<{
  change: AwardComparisonRow['change'];
  tooltip?: string;
}> = ({ change, tooltip }) =>
  change === 'unchanged' ? null : (
    <Badge
      variant={CHANGE_VARIANTS[change]}
      shape="pill"
      tone="outline"
      tooltip={tooltip}
    >
      {changeLabel(change)}
    </Badge>
  );

/**
 * Who changed an awarded item, for a change the applicant did not make: the
 * last to change it, or whoever added an item nobody requested.
 */
const getAwardAuthorLine = (row: AwardComparisonRow): string | null => {
  const awarded = row.awarded;
  if (!awarded) {
    return null;
  }
  if (awarded.modified_by_name) {
    return translate('Changed by {name}', { name: awarded.modified_by_name });
  }
  if (row.change === 'added' && awarded.created_by_name) {
    return translate('Added by {name}', { name: awarded.created_by_name });
  }
  return null;
};

/**
 * The applicant's answer to an item they may decline: optional until they
 * answer, declined once they decline it. None for an item they accepted, or
 * for one they were never asked about.
 */
const getAwardResponse = (
  row: AwardComparisonRow,
): 'declined' | 'optional' | null => {
  const awarded = row.awarded;
  if (awarded?.applicant_response === 'declined') {
    return 'declined';
  }
  if (
    awarded &&
    !awarded.applicant_response &&
    awarded.requested_offering.optional_to_accept
  ) {
    return 'optional';
  }
  return null;
};

const AwardResponseBadge: FC<{ row: AwardComparisonRow }> = ({ row }) => {
  const response = getAwardResponse(row);
  if (response === 'declined') {
    return (
      <Badge variant="danger" shape="pill" tone="outline">
        {translate('Declined by applicant')}
      </Badge>
    );
  }
  if (response === 'optional') {
    return (
      <Badge variant="info" shape="pill" tone="outline">
        {translate('Optional')}
      </Badge>
    );
  }
  return null;
};

/** An offering's name with the change badge beside it: one line for the
 * table row. The cell clips what does not fit, so the name gives way and the
 * badge stays whole. A second badge does not leave the name room on one line:
 * the badges then go under the name. */
const OfferingWithChange: FC<{
  name: string;
  nameClassName: string;
  change: AwardComparisonRow['change'];
  tooltip?: string;
  responseBadge?: ReactNode;
}> = ({ name, nameClassName, change, tooltip, responseBadge }) => {
  const nameNode = (
    <span
      className={classNames('min-w-0 truncate', nameClassName)}
      title={name}
    >
      {name}
    </span>
  );
  const changeBadge = change !== 'unchanged' && (
    <span className="shrink-0" data-testid="award-change-badge">
      <AwardChangeBadge change={change} tooltip={tooltip} />
    </span>
  );
  if (!responseBadge) {
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        {nameNode}
        {changeBadge}
      </span>
    );
  }
  return (
    <span className="flex min-w-0 flex-col gap-1">
      {nameNode}
      <span className="flex flex-wrap items-center gap-1.5">
        {changeBadge}
        <span className="shrink-0" data-testid="award-response-badge">
          {responseBadge}
        </span>
      </span>
    </span>
  );
};

/** The offering an item is awarded on, with the change badge where the
 * award differs from the request, and the applicant's answer to an item they
 * were asked about. */
export const AwardOfferingCell: FC<{ row: AwardComparisonRow }> = ({ row }) => (
  <OfferingWithChange
    name={(row.awarded ?? row.requested).requested_offering.offering_name}
    nameClassName={
      row.change === 'removed'
        ? 'text-quaternary line-through'
        : 'font-medium text-primary'
    }
    change={row.change}
    responseBadge={
      getAwardResponse(row) ? <AwardResponseBadge row={row} /> : undefined
    }
  />
);

/** The offering that was requested, with what became of it in the award: the
 * badge's tooltip names the offering a moved request went to. */
export const RequestedOfferingCell: FC<{
  row: ProposalResource;
  award?: AwardComparisonRow;
}> = ({ row, award }) => (
  <OfferingWithChange
    name={row.requested_offering.offering_name}
    nameClassName="text-primary"
    change={award?.change ?? 'unchanged'}
    tooltip={
      award?.change === 'moved'
        ? translate('To {offering}', {
            offering: award.awarded.requested_offering.offering_name,
          })
        : undefined
    }
  />
);

/**
 * What the row leaves out, as the expanded row's key/value details: the
 * plan and the options it answers (a QoS), with what they were asked for
 * where they differ, the amounts, where a moved item was requested and who
 * changed it.
 */
export const AwardDetails: FC<{
  row: AwardComparisonRow;
  /** Only where the award can be edited: elsewhere nobody can answer it. */
  showMissingOptions?: boolean;
  children?: ReactNode;
}> = ({ row, showMissingOptions, children }) => {
  const requestedPlan = row.requested?.requested_offering.plan_details;
  const planName = row.awarded ? row.awarded.plan_name : requestedPlan?.name;
  const planChanged =
    row.change === 'changed' &&
    requestedPlan?.name &&
    planName &&
    requestedPlan.name !== planName;
  const author = getAwardAuthorLine(row);
  return (
    <>
      {planName && (
        <PropertyItem
          label={translate('Plan')}
          value={
            planChanged
              ? translate('{plan} (requested {requested})', {
                  plan: planName,
                  requested: requestedPlan.name,
                })
              : planName
          }
        />
      )}
      {(row.optionLines ?? []).map((line) => (
        <PropertyItem
          key={line.key}
          label={line.label}
          value={
            'requested' in line
              ? translate('{value} (requested {requested})', {
                  value: line.value ?? translate('none'),
                  requested: line.requested ?? translate('none'),
                })
              : line.value
          }
        />
      ))}
      {!isAwardComparable(row) && (
        <PropertyItem
          label={translate('Amounts')}
          value={<AwardAmountsCell row={row} />}
        />
      )}
      {row.change === 'moved' && (
        <PropertyItem
          label={translate('Requested on')}
          value={row.requested.requested_offering.offering_name}
        />
      )}
      {author && (
        <PropertyItem
          label={translate('Changed')}
          value={<span data-testid="award-author">{author}</span>}
        />
      )}
      {showMissingOptions && <MissingOptionsHint item={row.awarded} />}
      {children}
    </>
  );
};

/**
 * The line's requested, recommended and awarded amounts side by side.
 * Nothing for a line that has no request to set the award against: its
 * amounts are among its details. With the proposal's requests, `requests`,
 * a recommendation shared by several requests of the offering is set against
 * their total.
 */
export const AwardAmountsComparison: FC<{
  row: AwardComparisonRow;
  requests?: RequestedResource[];
}> = ({ row, requests }) => {
  const { requested, awarded } = row;
  const components = getRequestableComponents(requested?.requested_offering);
  if (!isAwardComparable(row) || !components.length) {
    return null;
  }
  return (
    <div>
      <AmountsComparison
        id={`award-${(awarded ?? requested).uuid}`}
        components={components}
        requested={getRowLimits(requested)}
        recommended={requested.recommended_limits}
        awarded={awarded ? getRowLimits(awarded) : {}}
        offeringRequested={
          requests
            ? offeringRequestedTotals(
                requests,
                requested.requested_offering?.uuid,
              )
            : null
        }
      />
      {awarded && !hasRequestedAmount(awarded) && (
        <span className="mt-1.5 block text-danger text-xs">
          {translate('No amount awarded yet.')}
        </span>
      )}
    </div>
  );
};

const formatAmount = (value: number | undefined, unit?: string) =>
  value === undefined || value === null
    ? translate('none')
    : unit
      ? `${value} ${unit}`
      : String(value);

/**
 * Awarded amounts per component, with the requested figure beside any that
 * differs. An item moved to another offering has different components, so
 * the request is then listed on its own line rather than component by
 * component.
 */
export const AwardAmountsCell: FC<{ row: AwardComparisonRow }> = ({ row }) => {
  const { awarded, requested } = row;
  const source = awarded ?? requested;
  const components = getRequestableComponents(source.requested_offering);
  if (!components.length) {
    return <>{renderFieldOrDash(null)}</>;
  }
  const awardedLimits = awarded ? getRowLimits(awarded) : {};
  const requestedLimits = requested ? getRowLimits(requested) : {};
  const sameOffering =
    awarded &&
    requested &&
    awarded.requested_offering.uuid === requested.requested_offering.uuid;

  if (!awarded) {
    return (
      <div className="flex flex-col gap-1 text-quaternary">
        {components.map((component) => (
          <span key={component.type}>
            {component.name}:{' '}
            {formatAmount(
              requestedLimits[component.type],
              component.measured_unit,
            )}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {components.map((component) => {
        const value = awardedLimits[component.type];
        const asked = requestedLimits[component.type];
        const differs =
          sameOffering && Number(value ?? 0) !== Number(asked ?? 0);
        return (
          <span key={component.type}>
            {component.name}:{' '}
            <span className={differs ? 'font-medium' : undefined}>
              {formatAmount(value, component.measured_unit)}
            </span>
            {differs && (
              // Its own line, so a narrow column wraps between the figures
              // rather than inside one.
              <span className="block text-quaternary text-xs">
                {translate('requested {amount}', {
                  amount: formatAmount(asked, component.measured_unit),
                })}
              </span>
            )}
          </span>
        );
      })}
      {requested && !sameOffering && (
        <span className="text-quaternary text-xs">
          {translate('Requested:')}{' '}
          {getRequestableComponents(requested.requested_offering).map(
            (component, index) => (
              <Fragment key={component.type}>
                {index > 0 && ', '}
                {component.name}{' '}
                {formatAmount(
                  requestedLimits[component.type],
                  component.measured_unit,
                )}
              </Fragment>
            ),
          )}
        </span>
      )}
      {!hasRequestedAmount(awarded) && (
        <span className="text-danger text-xs">
          {translate('No amount awarded yet.')}
        </span>
      )}
    </div>
  );
};
