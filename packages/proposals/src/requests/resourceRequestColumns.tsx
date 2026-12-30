import { translate } from 'waldur-i18n-runtime';
import { formatOptionSummary } from 'waldur-marketplace';
import { Column, renderFieldOrDash } from 'waldur-table';

import { formatPrepaidMonths } from '../configuration/projectDetailsFields';

import { MissingOptionsHint } from './MissingOptionsHint';
import { getRequestedPrepaidMonths } from './prepaidDuration';
import { PurchaseOrderCell } from './PurchaseOrderCell';
import { asksRequestQuestions } from './requestAnswers';
import { UnansweredQuestionsHint } from './RequestAnswersBlock';
import { getRequestedResourceCost } from './requestedResourceCost';
import { RequestedResourceCostLabel } from './RequestedResourceCostLabel';
import { getRequestOptionSummary } from './requestedResourceOptions';
import { useRequestPresentation } from './requestPresentation';
import { ProposalResource } from './types';

/**
 * The offering, with the options the request answers ("QoS: parallel") under
 * it — they decide what is provisioned as much as the amounts do — and, where
 * the applicant can still act on it, the required ones it lacks, which keep
 * the proposal from being submitted.
 */
const RequestOfferingCell = ({
  row,
  showMissingOptions,
  proposalUuid,
}: {
  row: ProposalResource;
  showMissingOptions?: boolean;
  proposalUuid?: string;
}) => {
  const { currency } = useRequestPresentation();
  const summary = formatOptionSummary(getRequestOptionSummary(row, currency));
  return (
    <div>
      <div>{row.requested_offering.offering_name}</div>
      {summary ? <div className="text-tertiary">{summary}</div> : null}
      {showMissingOptions && <MissingOptionsHint item={row} />}
      {showMissingOptions && proposalUuid && asksRequestQuestions(row) ? (
        <UnansweredQuestionsHint
          proposalUuid={proposalUuid}
          requestUuid={row.uuid}
        />
      ) : null}
    </div>
  );
};

/**
 * What a requested resource shows in a list, wherever it is listed.
 *
 * The applicant's form and the reviewer's, manager's and staff's read-only
 * pages render the same rows, and the figures that decide an allocation — the
 * estimated cost, the subscription length, the purchase order — must read the
 * same on each. Provider and category live in the expanded row instead: the
 * progress rail narrows these panels, and six columns pushed what a reviewer
 * is here for behind a sideways scroll.
 *
 * The cells read the currency and wording from `RequestPresentationProvider`,
 * which goes around the table.
 */
export const resourceRequestColumns = ({
  offeringFilter,
  showMissingOptions,
  proposalUuid,
  pricesConcealed,
}: {
  /** Adds the inline offering filter the applicant's table supports. */
  offeringFilter?: boolean;
  /** Names the required options a request lacks: only where it can be
   * edited. A reviewer or call manager reading a submitted proposal cannot
   * answer them. */
  showMissingOptions?: boolean;
  /** The proposal the requests' answers are read with, for the questions a
   * request leaves unanswered (with `showMissingOptions`). */
  proposalUuid?: string;
  /** Prices are hidden on this deployment: the cost columns are left out. */
  pricesConcealed?: boolean;
} = {}): Column<ProposalResource>[] => [
  {
    title: translate('Offering'),
    render: ({ row }) => (
      <RequestOfferingCell
        row={row}
        showMissingOptions={showMissingOptions}
        proposalUuid={proposalUuid}
      />
    ),
    ...(offeringFilter
      ? {
          filter: 'offering',
          inlineFilter: (row) => ({
            offering_name: row.requested_offering.offering_name,
            offering_uuid: row.requested_offering.offering_uuid,
          }),
        }
      : {}),
  },
  // Estimated, not billed. Recurring and subscription charges get a column
  // each: they are paid differently.
  ...(pricesConcealed
    ? []
    : [
        {
          title: translate('Recurring'),
          render: ({ row }) => (
            <RequestedResourceCostLabel
              cost={getRequestedResourceCost(row)}
              part="monthly"
            />
          ),
        },
        {
          title: translate('Subscription'),
          render: ({ row }) => (
            <RequestedResourceCostLabel
              cost={getRequestedResourceCost(row)}
              part="oneTime"
            />
          ),
        },
      ]),
  {
    // In a column, so the longest can be seen without expanding rows.
    title: translate('Period'),
    render: ({ row }) => {
      const months = getRequestedPrepaidMonths(row);
      return <>{renderFieldOrDash(months && formatPrepaidMonths(months))}</>;
    },
  },
  {
    title: translate('Purchase order'),
    render: ({ row }) => <PurchaseOrderCell row={row} />,
  },
];
