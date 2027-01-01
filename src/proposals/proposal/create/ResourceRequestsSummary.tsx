import { useMemo } from 'react';

import { ResourceRequestsSummary as SharedResourceRequestsSummary } from 'waldur-proposals';

import { translate } from '@/i18n';
import { AwardComparisonRow } from '@/proposals/awardedResources';
import { PortalRequestPresentation } from '@/proposals/PortalRequestPresentation';
import { Proposal, ProposalResource, ProposalReview } from '@/proposals/types';
import { Column } from '@/table/types';

import { RequestedOfferingCell } from '../AwardComparison';
import { FieldReviewComments } from '../create-review/FieldReviewComments';
import { OwnOfferingsNote } from '../OwnOfferingsNote';

// Rich text answers need the portal's own markdown rules, which hold against
// its legacy reboot.
import '@/core/SafeMarkdown.scss';

/**
 * The offering column, with what became of the request in the award beside
 * the name for a viewer who may read it. Only a line the award changed is
 * marked: a badge on every row would bury the ones that differ.
 */
const offeringWithAwardColumn = (
  awardRows: AwardComparisonRow[],
): Column<ProposalResource> => ({
  title: translate('Offering'),
  // A long name is cut short inside the column instead of widening it.
  className: 'min-w-60 max-w-0',
  render: ({ row }) => (
    <RequestedOfferingCell
      row={row}
      award={awardRows.find((award) => award.requested?.uuid === row.uuid)}
    />
  ),
});

interface ResourceRequestsSummaryProps {
  proposal: Proposal;
  reviews?: ProposalReview[];
  /** The award set against the request; absent when the viewer cannot read it. */
  awardRows?: AwardComparisonRow[];
}

/** The shared card, with the award's changes and the reviewers' comments. */
export const ResourceRequestsSummary = ({
  proposal,
  reviews,
  awardRows,
}: ResourceRequestsSummaryProps) => {
  const offeringColumn = useMemo(
    () => (awardRows ? offeringWithAwardColumn(awardRows) : undefined),
    [awardRows],
  );
  return (
    <PortalRequestPresentation>
      <SharedResourceRequestsSummary
        proposal={proposal}
        awardRows={awardRows}
        offeringColumn={offeringColumn}
        note={<OwnOfferingsNote proposal={proposal} />}
        comments={
          reviews?.some((review) => review?.comment_resource_requests) ? (
            <FieldReviewComments
              reviews={reviews}
              fieldName="comment_resource_requests"
              nested
              space={0}
              className="mt-4"
            />
          ) : undefined
        }
      />
    </PortalRequestPresentation>
  );
};
