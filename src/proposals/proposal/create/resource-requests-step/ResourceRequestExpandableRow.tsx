import { offeringRequestedTotals } from 'waldur-proposals';
import { PropertyItem, PropertyList } from 'waldur-ui';

import { translate } from '@/i18n';
import { formatComponentQuantity } from '@/marketplace/common/componentQuantity';
import { AmountsComparison } from '@/proposals/AmountsComparison';
import {
  AwardComparisonRow,
  isAwardComparable,
} from '@/proposals/awardedResources';
import {
  getRequestableComponents,
  getRowLimits,
} from '@/proposals/requestedResourceCost';
import { ProposalResource } from '@/proposals/types';
import { useProposalResourceRows } from '@/proposals/useProposalResourceRows';
import { BooleanField } from '@/table/BooleanField';
import { ExpandableContainer } from '@/table/ExpandableContainer';
import { renderFieldOrDash } from '@/table/utils';

import { asksRequestQuestions } from './requestAnswers';
import { RequestAnswers } from './RequestAnswersBlock';
import { SlurmPlacementFields } from './SlurmPlacementFields';

/** An offering option's answer, as the request form took it. */
const renderOption = (value: unknown) =>
  typeof value === 'boolean' ? (
    <BooleanField value={value} />
  ) : value && typeof value === 'object' ? (
    (value as any).name || (value as any).value || JSON.stringify(value)
  ) : (
    renderFieldOrDash(value as any)
  );

/**
 * A request's details as key/value rows: where it is run, the answers to the
 * offering's options, the amount asked for each component, and the answers
 * to the questions the call offering asks of each request (read with the
 * proposal, `proposalUuid`). The costs are the table's own columns, so they
 * are not repeated.
 */
export const ResourceRequestExpandableRow = ({
  row,
  proposalUuid,
  award,
}: {
  row: ProposalResource;
  proposalUuid?: string;
  /** What became of the request in the award, for a viewer who may read it. */
  award?: AwardComparisonRow;
}) => {
  const offering = row.requested_offering;
  const attributes = row.attributes ?? {};
  // Requested limits live on the resource itself; requests written before
  // limits moved to their own field still carry them in attributes.
  const limits = getRowLimits(row);
  const components = getRequestableComponents(offering);
  const options = offering.options;
  const awarded =
    award && isAwardComparable(award)
      ? award.awarded
        ? getRowLimits(award.awarded)
        : {}
      : null;
  const compares = Boolean(row.recommended_limits || awarded);
  // The recommendation is for the whole offering: read the proposal's other
  // requests of it (the query the requests table shares) to set it against.
  const { data: proposalRows } = useProposalResourceRows(
    row.recommended_limits && proposalUuid ? proposalUuid : '',
  );

  return (
    <ExpandableContainer>
      <PropertyList
        as="div"
        variant="summary"
        hideIfEmpty={false}
        className="flex flex-col gap-6"
      >
        <PropertyList.Section>
          <PropertyItem
            label={translate('Provider')}
            value={offering.provider_name}
          />
          <PropertyItem
            label={translate('Category')}
            value={offering.category_name}
          />
          <SlurmPlacementFields attributes={attributes} />
          {options?.order?.map((key) => (
            <PropertyItem
              key={key}
              label={options.options[key]?.label ?? key}
              value={renderOption(attributes[key])}
            />
          ))}
        </PropertyList.Section>
        {components.length > 0 && compares ? (
          <AmountsComparison
            id={`request-${row.uuid}`}
            components={components}
            requested={limits}
            recommended={row.recommended_limits}
            awarded={awarded}
            offeringRequested={
              proposalRows
                ? offeringRequestedTotals(proposalRows, offering.uuid)
                : null
            }
          />
        ) : components.length > 0 ? (
          <div>
            <h6 className="mb-2.5">{translate('Requested amounts')}</h6>
            <PropertyList.Section>
              {components.map((component) => (
                <PropertyItem
                  key={component.type}
                  label={component.name}
                  value={
                    formatComponentQuantity(
                      limits[component.type],
                      component,
                    ) || translate('Not requested')
                  }
                />
              ))}
            </PropertyList.Section>
          </div>
        ) : null}
        {proposalUuid && asksRequestQuestions(row) ? (
          <RequestAnswers proposalUuid={proposalUuid} requestUuid={row.uuid} />
        ) : null}
      </PropertyList>
    </ExpandableContainer>
  );
};

/**
 * The expandable row of a proposal's requests table, bound to the proposal
 * the answers are read with. Built once per proposal: a new component on
 * every render would remount each expanded row.
 */
export const requestExpandableRowFor = (
  proposalUuid: string,
  awardRows?: AwardComparisonRow[],
) =>
  function ProposalResourceRequestRow({ row }: { row: ProposalResource }) {
    return (
      <ResourceRequestExpandableRow
        row={row}
        proposalUuid={proposalUuid}
        award={awardRows?.find((award) => award.requested?.uuid === row.uuid)}
      />
    );
  };
